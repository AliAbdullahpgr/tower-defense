import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { GameEngineState } from "./engine";
import type { MapId } from "./types";
import { palaceDamage } from "./court3d";

// Coordinates use tile units. Each entry describes a miniature scene around a landmark.
const kits = {
  farm: [
    ["building_windmill_blue", 0, 0, 1.52],
    ["building_grain", 0.73, 0.24, 0.7],
    ["fence_wood_straight", 0.55, 0.68, 0.82],
    ["wheelbarrow", -0.59, 0.32, 0.44],
  ],
  village: [
    ["building_home_A_blue", 0, 0, 1.06],
    ["building_well_blue", 0.72, 0.16, 0.56],
    ["barrel", -0.54, 0.33, 0.27],
    ["crate_A_big", -0.35, 0.54, 0.32],
  ],
  camp: [
    ["tent", 0, 0, 1.04],
    ["target", 0.66, 0.18, 0.54],
    ["resource_lumber", -0.48, 0.34, 0.52],
    ["flag_red", -0.48, -0.31, 0.91],
  ],
  ruins: [
    ["building_destroyed", 0, 0, 1.18],
    ["rock_single_B", -0.55, 0.26, 0.48],
    ["tree_single_B", 0.49, -0.27, 0.87],
  ],
  peak: [
    ["mountain_A_grass_trees", 0, 0, 1.47],
    ["rock_single_D", -0.6, 0.41, 0.51],
  ],
} as const;
type Site = [keyof typeof kits, number, number];
export const settlements: Record<MapId, Site[]> = {
  serpentine: [
    ["camp", 1, 2],
    ["farm", 5, 6],
    ["peak", 9, 1],
    ["village", 13, 9],
    ["ruins", 16, 1],
  ],
  crossroads: [
    ["camp", 2, 1],
    ["village", 5, 4],
    ["farm", 8, 9],
    ["peak", 14, 2],
    ["ruins", 16, 10],
  ],
  maze: [
    ["ruins", 2, 1],
    ["peak", 6, 7],
    ["camp", 9, 2],
    ["ruins", 11, 8],
    ["village", 16, 3],
  ],
  spiral: [
    ["peak", 0, 2],
    ["ruins", 4, 4],
    ["village", 8, 5],
    ["camp", 12, 7],
    ["farm", 17, 8],
  ],
  starfall: [["camp",1,5],["peak",5,1],["village",6,8],["ruins",10,4],["peak",15,9]],
  gauntlet: [
    ["camp", 1, 3],
    ["peak", 4, 7],
    ["village", 7, 4],
    ["ruins", 10, 8],
    ["peak", 14, 1],
    ["farm", 16, 9],
  ],
};

type Placement = { matrix: T.Matrix4; cell: string; tint: T.Color };
export function createKingdom() {
  const group = new T.Group();
  let closed = false,
    source: T.Group | undefined,
    previous = "";
  const batches: { mesh: T.InstancedMesh; items: Placement[] }[] = [];
  const materials = new Set<T.Material>();
  const geometries = new Set<T.BufferGeometry>();
  const textures = new Set<T.Texture>();
  function clean() {
    for (const { mesh } of batches) mesh.dispose();
    batches.length = 0;
    group.clear();
    for (const item of [...materials, ...geometries, ...textures])
      item.dispose();
  }
  new GLTFLoader().load(
    "/art/world/kingdom.glb",
    g => {
      source = g.scene;
      source.updateMatrixWorld(true);
      source.traverse(o => {
        if (o instanceof T.Mesh) {
          geometries.add(o.geometry);
          materials.add(o.material);
          if (o.material.map) textures.add(o.material.map);
        }
      });
      if (closed) clean();
    },
    undefined,
    () => {
      if (!closed)
        console.warn("Scenery unavailable. Playing with base terrain.");
    }
  );
  function layout(s: GameEngineState) {
    const plan = new Map<string, Placement[]>();
    function put(
      name: string,
      x: number,
      z: number,
      size: number,
      yaw = 0,
      h = 0,
      tint = "#ffffff",
      fixed = false
    ) {
      const cell = Math.floor(x) + "," + Math.floor(z);
      if (!fixed && (s.pathCells.has(cell) || s.powerSpots.has(cell))) return;
      const matrix = new T.Matrix4()
        .makeRotationY(yaw)
        .scale(new T.Vector3(size, size, size))
        .setPosition(x, h, z);
      if (!plan.has(name)) plan.set(name, []);
      plan
        .get(name)!
        .push({ matrix, cell: fixed ? "" : cell, tint: new T.Color(tint) });
    }
    const end = s.waypoints[s.waypoints.length - 1][1] + 0.5;
    put(
      "building_castle_blue",
      19.02,
      end,
      3.28,
      -Math.PI / 2,
      0.04,
      "#ffffff",
      true
    );
    put("flag_blue", 18.04, end + 0.78, 1.46, 0, 0, "#ffffff", true);
    put(
      "flag_red",
      0.68,
      s.waypoints[0][1] - 0.05,
      1.17,
      0,
      0,
      "#ffffff",
      true
    );
    for (const [key, col, row] of settlements[s.mapId]) {
      for (const [name, dx, dz, size] of kits[key])
        put(name, col + 0.5 + dx, row + 0.5 + dz, size, -0.33);
    }
    let seed = 427 + s.pathCells.size;
    const rand = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
    const colors = {
      serpentine: "#e5ffbf",
      starfall: "#cfafff",
      gauntlet: "#a7eaff",
      maze: "#ff9c67",
      spiral: "#83ffe2",
      crossroads: "#ffee8a",
    };
    for (let x = 0; x < 18; x++)
      for (let z = 0; z < 12; z++) {
        if (
          rand() > 0.36 ||
          settlements[s.mapId].some(
            ([, i, j]) => Math.hypot(i - x, j - z) < 1.8
          )
        )
          continue;
        const tree = rand() > 0.26;
        const model = tree
          ? ["tree_single_A", "tree_single_B", "trees_B_small"][
              Math.floor(rand() * 3)
            ]
          : rand() < 0.5
            ? "rock_single_D"
            : "rock_single_B";
        put(
          model,
          x + 0.38 + rand() * 0.24,
          z + 0.35 + rand() * 0.3,
          tree ? 0.61 + rand() * 0.67 : 0.32 + rand() * 0.38,
          rand() * 6,
          0,
          tree ? colors[s.mapId] : "#ffffff"
        );
      }
    for (const [name, items] of plan) {
      const root = source!.getObjectByName(name);
      if (!root) throw new Error("Missing scenery blueprint " + name);
      root.traverse(part => {
        if (!(part instanceof T.Mesh)) return;
        const mesh = new T.InstancedMesh(
          part.geometry,
          part.material,
          items.length
        );
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        mesh.name = name;
        group.add(mesh);
        batches.push({
          mesh,
          items: items.map(i => ({
            ...i,
            matrix: i.matrix.clone().multiply(part.matrixWorld),
          })),
        });
      });
    }
  }
  function update(s: GameEngineState) {
    if (!source) return;
    const damage = palaceDamage(s);
    const key =
      s.mapId + ":" + damage + ":" + Array.from(s.towerCells).join(";");
    if (key === previous) return;
    if (!previous.startsWith(s.mapId + ":")) {
      for (const { mesh } of batches) mesh.dispose();
      group.clear();
      batches.length = 0;
      layout(s);
    }
    previous = key;
    for (const { mesh, items } of batches) {
      mesh.count = 0;
      for (const item of items)
        if (!s.towerCells.has(item.cell)) {
          if (mesh.name === "building_castle_blue") {
            item.tint.setRGB(
              1 - damage * 0.48,
              1 - damage * 0.74,
              1 - damage * 0.81
            );
          }
          mesh.setMatrixAt(mesh.count, item.matrix);
          mesh.setColorAt(mesh.count++, item.tint);
        }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
  return {
    group,
    update,
    dispose() {
      closed = true;
      clean();
    },
  };
}
