import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { GameEngineState } from "./engine";
import type { Tower, TowerType } from "./types";

const hues: Record<TowerType, number> = {
  archer: 0x168056,
  mage: 0x964de4,
  cannon: 0xe55132,
  frost: 0x62deff,
  lightning: 0xffcc28,
  poison: 0x8fe43b,
  ballista: 0xdc762b,
  catapult: 0x994126,
  infantry: 0xcf3549,
  hero: 0x4050c5,
  beastmaster: 0xd76c26,
  necromancer: 0x653d99,
  tesla: 0x1bc9de,
  archer_barracks: 0x279f47,
  pikeman_barracks: 0x357bab,
  paladin_shrine: 0xffc239,
};
const iron = 0x364056,
  dark = 0x222439,
  gold = 0xffbc43,
  timber = 0x78402a;
const ivory = 0xffefd2,
  stone = 0xafa89e,
  silver = 0xadc9db;
const pi = Math.PI;

// Stable asset keys correspond to ground-centered nodes in castle.glb.
const blueprints = {
  archer: ["lookout", "hexagon-roof"],
  mage: ["hex", null],
  cannon: ["round", null],
  frost: ["hex", null],
  lightning: ["round", null],
  poison: ["hex", null],
  ballista: ["keep", null],
  catapult: ["round", null],
  infantry: ["gate", "square-top-roof"],
  hero: ["keep", "square-top-roof-high-windows"],
  beastmaster: ["lookout", "hexagon-roof-secondary"],
  necromancer: ["hex", "hexagon-roof"],
  tesla: ["keep", null],
  archer_barracks: ["gallery", "square-top-roof-rounded"],
  pikeman_barracks: ["gate", "square-top-roof-high-windows"],
  paladin_shrine: ["hex", "hexagon-roof-secondary"],
} as const satisfies Record<TowerType, readonly [string, string | null]>;

const specColors: Record<string, number> = {
  sharpshooter: 0x24d7aa,
  rapidfire: 0x92d943,
  inferno: 0xff5222,
  archmage: 0xdd6fff,
  mortar: 0xff9e25,
  shrapnel: 0x85c8ff,
  deepfreeze: 0x3987ff,
  blizzard: 0xc1ffff,
  tempest: 0x79adff,
  thunderlord: 0xffb409,
  plague: 0xc1ea15,
  venom: 0x35f395,
  penetrator: 0x2eb2ee,
  siegebreaker: 0xf04e3e,
  meteor: 0xff592c,
  trebuchet: 0x4689ef,
  supercoil: 0x1ffff9,
  overload: 0xe566ff,
  lich: 0xad53fa,
  soulharvest: 0x4affb3,
};
type Castle = Map<string, THREE.BufferGeometry>;
async function loadCastle() {
  const { scene } = await new GLTFLoader().loadAsync("/art/towers/castle.glb");
  const kit: Castle = new Map();
  scene.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    const source = node.geometry as THREE.BufferGeometry;
    const geometry = source.index ? source.toNonIndexed() : source;
    geometry.computeVertexNormals();
    kit.set(node.name, geometry);
    if (source !== geometry) source.dispose();
    node.material.dispose();
  });
  return kit;
}

// Bake the masonry separately from the moving crown. All copies of a given
// design share these two vertex-colored geometries.
function sculpt(type: TowerType, level: number, kit?: Castle, spec?: string, royal=false) {
  const pieces: THREE.BufferGeometry[] = [];
  const hue = (spec && specColors[spec]) || hues[type],
    trim = level >= 2 ? gold : silver;
  function add(
    g: THREE.BufferGeometry,
    c: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0
  ) {
    const part = g.index ? g.toNonIndexed() : g;
    part.deleteAttribute("uv");
    part.rotateZ(rz).rotateX(rx).rotateY(ry).translate(x, y, z);
    const color = new THREE.Color(c);
    const rgb = new Float32Array(part.getAttribute("position").count * 3);
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i);
    part.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
    pieces.push(part);
  }
  function bake() {
    const merged = mergeGeometries(pieces);
    pieces.length = 0;
    return merged;
  }
  function box(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    ry = 0,
    rx = 0,
    rz = 0
  ) {
    add(new THREE.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz);
  }
  function drum(
    c: number,
    y: number,
    bottom: number,
    top: number,
    h: number,
    x = 0,
    z = 0,
    sides = 8
  ) {
    add(
      new THREE.CylinderGeometry(top, bottom, h, sides),
      c,
      x,
      y,
      z,
      0,
      pi / sides
    );
  }
  function gem(
    c: number,
    x: number,
    y: number,
    z: number,
    r: number,
    height = r
  ) {
    add(new THREE.OctahedronGeometry().scale(r, height, r), c, x, y, z);
  }
  function ring(
    count: number,
    r: number,
    build: (x: number, z: number, a: number) => void
  ) {
    for (let i = 0; i < count; i++) {
      const a = (2 * pi * i) / count;
      build(Math.sin(a) * r, Math.cos(a) * r, a);
    }
  }

  function modulePart(
    name: string,
    y: number,
    width: number,
    height: number,
    depth = width
  ) {
    const g = kit!.get(name)!.clone();
    const colors = g.getAttribute("color");
    const rgb = new Float32Array(colors.count * 3);
    const accent = new THREE.Color(hue);
    const c = new THREE.Color();
    for (let i = 0; i < colors.count; i++) {
      c.fromBufferAttribute(colors, i);
      // The castle atlas uses a blue gradient for all cloth and roof tiles.
      if (c.b > c.r * 2) c.copy(accent).multiplyScalar(c.g * 2.6 + 0.38);
      else if (type === "necromancer") c.multiplyScalar(0.34);
      else if (c.r > c.g * 2.4) c.multiplyScalar(0.57);
      c.toArray(rgb, i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
    pieces.push(g.scale(width, height, depth).translate(0, y, 0));
  }
  const [layout, roofModel] = blueprints[type];
  const siege = type === "cannon" || type === "ballista" || type === "catapult";
  const hall = [
    "infantry",
    "hero",
    "beastmaster",
    "necromancer",
    "archer_barracks",
    "pikeman_barracks",
    "paladin_shrine",
  ].includes(type);
  const wood = siege || type === "archer" || type === "beastmaster";
  const wall = wood ? timber : type === "necromancer" ? iron : stone;
  if(royal){
    drum(gold,0.59,0.018,0.018,1.18,-0.38,0.34);
    box(0x334da1,-0.55,1.02,0.34,0.34,0.22,0.021);
    box(gold,-0.55,1.02,0.34,0.075,0.16,0.026);
    gem(gold,-0.38,1.2,0.34,0.045);
  }
  const h = (siege ? 0.53 : hall ? 0.82 : 1.04) + 0.055 * (level - 1);
  drum(iron, 0.062, 0.485, 0.46, 0.124);
  if (kit) {
    if (layout === "round") {
      modulePart("tower-base", 0.095, 0.768, h - 0.13);
      modulePart("tower-top", h - 0.045, 0.87, 0.16);
    } else if (layout === "hex" || layout === "lookout") {
      modulePart("tower-hexagon-base", 0.095, 0.8, h - 0.344, 0.693);
      modulePart("tower-hexagon-mid", h - 0.26, 0.83, 0.277, 0.719);
      modulePart(
        layout === "hex" ? "tower-hexagon-top" : "tower-hexagon-top-wood",
        h + 0.007,
        0.82,
        layout === "hex" ? 0.109 : 0.173,
        0.71
      );
    } else {
      const wallName =
        layout === "gate" ? "door" : layout === "gallery" ? "open" : "windows";
      modulePart("tower-square-mid-" + wallName, 0.088, 0.68, h - 0.159);
      modulePart("tower-square-top-color", h - 0.081, 0.753, 0.215);
    }
    drum(iron, h + 0.074, 0.36, 0.36, 0.049);
    drum(level > 1 ? gold : hue, 0.133, 0.46, 0.44, 0.062);
  } else {
    drum(stone, 0.145, 0.46, 0.406, 0.09);
    drum(wall, h / 2 + 0.08, 0.36, 0.285, h - 0.16);
    ring(8, 0.303, (x, z, a) => {
      box(
        wood ? 0xb56836 : ivory,
        x,
        h / 2 + 0.085,
        z,
        0.066,
        h - 0.15,
        0.08,
        a
      );
    });
    drum(dark, h - 0.05, 0.32, 0.42, 0.13);
    drum(trim, h + 0.021, 0.426, 0.426, 0.042);
    drum(wall, h + 0.066, 0.408, 0.4, 0.058);
  }
  // Stone courses and projecting timber galleries are merged once per blueprint.
  const square = layout === "gate" || layout === "gallery" || layout === "keep";
  const tones = [0x938375, 0xbaa895, 0xd0bfa6, 0xafa18e, 0xc9b396];
  const count = square ? 4 : 12;
  const courses = Math.max(2, Math.floor((h - 0.24) / 0.105));
  const rise = (h - 0.24) / courses;
  for (let row = 0; row < courses; row++) {
    for (let i = 0; i < count; i++) {
      const a = (2 * pi * (i + (square ? 0 : (row % 2) * 0.5))) / count;
      const r = square ? 0.349 : 0.389 - row * 0.002;
      const block = (offset: number, width: number, k: number) =>
        box(
          tones[(i * 3 + row * 7 + k) % 5],
          r * Math.sin(a) + offset * Math.cos(a),
          0.17 + (row + 0.5) * rise,
          r * Math.cos(a) - offset * Math.sin(a),
          width,
          rise - 0.007,
          0.049,
          a
        );
      if (square) {
        let x = -0.37;
        for (const w of row % 2
          ? [0.12, 0.25, 0.25, 0.12]
          : [0.24, 0.26, 0.24]) {
          block(x + w / 2, w - 0.008, Math.round(x * 10) + 5);
          x += w;
        }
      } else block(0, 0.207, 0);
    }
  }
  if (!siege)
    ring(square ? 4 : 6, square ? 0.38 : 0.407, (x, z, a) => {
      box(dark, x, h * 0.61, z, 0.087, 0.235, 0.037, a);
      box(0xffbc62, x * 1.048, h * 0.61, z * 1.048, 0.031, 0.158, 0.012, a);
      for (const sign of [-1, 1]) {
        const offset = sign * (square ? 0.292 : 0.139);
        box(
          timber,
          x + Math.cos(a) * offset,
          h - 0.07,
          z - Math.sin(a) * offset,
          0.055,
          0.17,
          0.137,
          a,
          -0.32
        );
      }
      box(stone, x, h * 0.61 + 0.13, z, 0.135, 0.044, 0.065, a);
      box(ivory, x, h * 0.61 - 0.13, z, 0.132, 0.035, 0.074, a);
    });
  box(dark, 0, 0.297, 0.414, 0.191, 0.28, 0.041);
  for (let i = -2; i <= 2; i++)
    box(timber, i * 0.031, 0.29, 0.442, 0.029, 0.235 - 0.008 * i * i, 0.025);
  for (const y of [0.22, 0.356]) box(iron, 0, y, 0.462, 0.153, 0.019, 0.011);
  for (let k = 0; k < 9; k++) {
    const a = (k * pi) / 8;
    box(
      tones[k % 5],
      0.106 * Math.cos(a),
      0.411 + 0.106 * Math.sin(a),
      0.423,
      0.046,
      0.039,
      0.063,
      0,
      0,
      a
    );
  }
  if (level >= 2) drum(trim, 0.219, 0.383, 0.375, 0.058);
  if (level >= 3)
    ring(4, 0.37, (x, z) => {
      drum(iron, h / 2 + 0.07, 0.09, 0.065, h - 0.15, x, z, 5);
      drum(gold, h, 0.085, 0, 0.19, x, z, 5);
    });
  if (level === 4)
    ring(8, 0.416, (x, z, a) =>
      gem(a % (pi / 2) === 0 ? ivory : hue, x, h + 0.135, z, 0.068, 0.15)
    );

  if (hall || type === "archer") {
    const shrine = type === "paladin_shrine";
    // Paired shutters, projecting joists and a heraldic pennant below the eaves.
    if (square)
      ring(4, 0.39, (x, z, a) => {
        for (const side of [-1, 1]) {
          const offset = 0.2 * side;
          box(
            timber,
            x + offset * Math.cos(a),
            h * 0.55,
            z - offset * Math.sin(a),
            0.04,
            h - 0.23,
            0.057,
            a
          );
          box(
            timber,
            x + offset * Math.cos(a),
            h - 0.18,
            z - offset * Math.sin(a),
            0.045,
            0.27,
            0.055,
            a,
            0,
            side * 0.65
          );
          box(
            0x3e322d,
            x + offset * Math.cos(a),
            h - 0.08,
            z - offset * Math.sin(a),
            0.068,
            0.081,
            0.197,
            a
          );
        }
        box(iron, x, h - 0.018, z, 0.76, 0.038, 0.076, a);
        if (Math.abs(z) < 0.1) {
          box(hue, x * 1.1, h * 0.53, z, 0.18, 0.3, 0.025, a);
          box(gold, x * 1.14, h * 0.56, z, 0.075, 0.075, 0.024, a, 0, pi / 4);
        }
      });
    const roof = type === "archer" ? h + 0.29 : h + 0.135;
    if (kit && roofModel) {
      if (type === "archer")
        modulePart("tower-hexagon-top-wood", h + 0.17, 0.81, 0.14, 0.7);
      const hex = roofModel.startsWith("hexagon");
      modulePart(
        "tower-" + roofModel,
        roof - 0.045,
        hex ? 0.96 : 0.805,
        0.446,
        hex ? 0.831 : 0.805
      );
    } else {
      box(dark, 0, 0.32, 0.335, 0.205, 0.31, 0.055);
      box(timber, 0, 0.296, 0.367, 0.15, 0.26, 0.024);
      box(gold, 0, 0.38, 0.385, 0.145, 0.025, 0.02);
      box(stone, 0, 0.117, 0.416, 0.255, 0.075, 0.15);
      if (type === "archer") {
        drum(dark, h + 0.18, 0.245, 0.225, 0.215);
        ring(6, 0.31, (x, z) =>
          drum(timber, h + 0.18, 0.039, 0.039, 0.23, x, z, 5)
        );
      }
      const sides = type === "archer" || shrine ? 8 : 4;
      drum(dark, roof, 0.485, 0.47, 0.065, 0, 0, sides);
      drum(hue, roof + 0.123, 0.498, 0.234, 0.208, 0, 0, sides);
      drum(
        level >= 2 ? gold : dark,
        roof + 0.223,
        0.266,
        0.26,
        0.035,
        0,
        0,
        sides
      );
      drum(hue, roof + 0.31, 0.29, 0.035, 0.165, 0, 0, sides);
    }
    if (shrine || type === "hero") {
      box(gold, 0, roof + 0.47, 0, 0.054, 0.27, 0.054);
      box(gold, 0, roof + 0.51, 0, 0.205, 0.056, 0.054);
      gem(ivory, 0, roof + 0.51, 0.035, 0.043);
    } else if (type === "necromancer") {
      gem(0x86ffad, 0, roof + 0.454, 0, 0.109, 0.155);
    } else {
      drum(gold, roof + 0.46, 0.022, 0.022, 0.235);
      box(hue, 0.115, roof + 0.51, 0, 0.225, 0.119, 0.03);
      box(ivory, 0.07, roof + 0.51, 0, 0.034, 0.121, 0.032);
    }
    for (const s of [-1, 1]) {
      if (type === "pikeman_barracks" || type === "archer_barracks") {
        drum(timber, h, 0.021, 0.021, 0.88, 0.28 * s, 0.24);
        gem(
          type === "pikeman_barracks" ? silver : ivory,
          0.28 * s,
          h + 0.45,
          0.24,
          0.073,
          0.161
        );
      } else if (type === "beastmaster" || type === "necromancer") {
        add(
          new THREE.ConeGeometry(0.09, 0.37, 6),
          ivory,
          0.281 * s,
          roof + 0.16,
          0.17,
          0,
          0,
          -s * 0.35
        );
      }
    }
    return { base: bake(), crown: null, siege };
  }
  const base = bake();
  if (kit && (type === "ballista" || type === "catapult")) {
    const trebuchet = spec === "trebuchet";
    modulePart(
      trebuchet ? "siege-trebuchet" : "siege-" + type,
      h + 0.097,
      0.676,
      trebuchet ? 0.972 : type === "ballista" ? 0.527 : 0.725,
      0.964
    );
  } else if (siege) {
    drum(iron, h + 0.158, 0.31, 0.26, 0.14);
    for (const s of [-1, 1]) {
      box(timber, s * 0.187, h + 0.31, 0, 0.091, 0.26, 0.42);
      add(
        new THREE.CylinderGeometry(0.133, 0.133, 0.078, 10),
        trim,
        s * 0.246,
        h + 0.31,
        0,
        0,
        0,
        pi / 2
      );
      box(hue, s * 0.292, h + 0.31, 0, 0.034, 0.08, 0.08);
    }
    if (type === "cannon") {
      const tube = (c: number, z: number, r: number, length: number) =>
        add(
          new THREE.CylinderGeometry(r, r, length, 12),
          c,
          0,
          h + 0.371 + z * 0.32,
          z,
          pi / 2 - 0.31
        );
      tube(iron, 0.05, 0.179, 0.67);
      tube(hue, -0.141, 0.194, 0.076);
      tube(trim, 0.284, 0.193, 0.066);
      tube(dark, 0.396, 0.208, 0.124);
      tube(0x100f18, 0.46, 0.149, 0.016);
      tube(0xff6c2d, 0.47, 0.081, 0.012);
    } else if (type === "ballista") {
      box(timber, 0, h + 0.39, 0, 0.16, 0.15, 0.796);
      for (const s of [-1, 1]) {
        box(trim, s * 0.21, h + 0.42, 0.14, 0.49, 0.087, 0.074, s * 0.48);
        box(ivory, s * 0.21, h + 0.47, -0.162, 0.544, 0.018, 0.022, -s * 0.65);
      }
      box(iron, 0, h + 0.49, 0.03, 0.049, 0.05, 0.776);
      gem(silver, 0, h + 0.49, 0.42, 0.091);
    } else {
      box(timber, 0, h + 0.415, 0, 0.117, 0.12, 0.946, 0.0, 0.75);
      drum(trim, h + 0.73, 0.115, 0.185, 0.119, 0, -0.312);
      add(new THREE.DodecahedronGeometry(0.152), iron, 0, h + 0.84, -0.312);
    }
  } else if (type === "tesla" || type === "lightning") {
    drum(iron, h + 0.29, 0.145, 0.084, 0.428);
    for (let i = 0; i < 4; i++)
      drum(
        i % 2 ? hue : trim,
        h + 0.146 + i * 0.091,
        0.286 - i * 0.031,
        0.275 - i * 0.031,
        0.046
      );
    add(new THREE.IcosahedronGeometry(0.158, 1), hue, 0, h + 0.553, 0);
    if (type === "lightning")
      ring(3, 0.296, (x, z) => drum(gold, h + 0.284, 0.066, 0, 0.406, x, z));
  } else if (type === "poison") {
    drum(iron, h + 0.245, 0.195, 0.365, 0.263);
    drum(trim, h + 0.367, 0.373, 0.373, 0.054);
    drum(hue, h + 0.398, 0.326, 0.326, 0.024);
    gem(hue, 0.074, h + 0.527, 0.068, 0.107);
    gem(0xdcff85, -0.135, h + 0.654, -0.029, 0.064);
  } else {
    const ice = type === "frost";
    ring(ice ? 6 : 4, 0.289, (x, z) => {
      if (ice) gem(0xb8f9ff, x, h + 0.246, z, 0.107, 0.212);
      else drum(trim, h + 0.241, 0.061, 0, 0.316, x, z, 5);
    });
    gem(hue, 0, h + 0.426, 0, 0.263, 0.355);
    gem(ice ? ivory : 0xffa4ff, 0, h + 0.642, 0, 0.141, 0.171);
    if (!ice)
      add(
        new THREE.TorusGeometry(0.292, 0.021, 5, 16),
        gold,
        0,
        h + 0.431,
        0,
        1.18
      );
  }
  return { base, crown: bake(), siege };
}

export function makeTowers() {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
  });
  let kit: Castle | undefined;
  let disposed = false;
  if (typeof window !== "undefined")
    void loadCastle()
      .then(loaded => {
        if (disposed) loaded.forEach(g => g.dispose());
        else kit = loaded;
      })
      .catch(err => console.warn("Using built-in tower models", err));
  const models = new Map<string, ReturnType<typeof sculpt>>();
  const live = new Map<
    Tower["id"],
    { landed: number; key: string; base: THREE.Mesh; crown?: THREE.Mesh }
  >();
  function mesh(g: THREE.BufferGeometry) {
    const m = new THREE.Mesh(g, material);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
  const glass = material.clone();
  glass.transparent = true;
  glass.opacity = 0.88;
  let held: THREE.Mesh | undefined,
    heldKey = "";
  function update(
    s: GameEngineState,
    time: number,
    preview?: { col: number; row: number; valid: boolean }
  ) {
    const now = performance.now();
    const royal=s.unlockedRank>=2;
    const type = s.selectedTowerType;
    if (held) held.visible = false;
    if (type && preview) {
      const key = type + "1" + (kit ? ":castle" : "")+(royal?":royal":"");
      if (!held || heldKey !== key) {
        if (held) group.remove(held);
        const model = models.get(key) ?? sculpt(type, 1, kit,undefined,royal);
        models.set(key, model);
        held = mesh(model.base);
        held.material = glass;
        if (model.crown) {
          const top = mesh(model.crown);
          top.material = glass;
          held.add(top);
        }
        group.add(held);
        heldKey = key;
      }
      held.visible = true;
      glass.color.set(preview.valid ? 0xffffff : 0xff6464);
      glass.emissive.set(preview.valid ? 0x132319 : 0x750808);
      held.position.set(
        preview.col + 0.5,
        0.38 + 0.045 * Math.sin(now * 0.006),
        preview.row + 0.5
      );
      held.rotation.y = 0.1 * Math.sin(now * 0.004);
    }
    const ids = new Set(s.towers.map(t => t.id));
    for (const [id, item] of live)
      if (!ids.has(id)) {
        group.remove(item.base);
        live.delete(id);
      }
    for (const t of s.towers) {
      const key =
        t.type + t.level + (t.specialization ?? "") + (kit ? ":castle" : "")+(royal?":royal":"");
      let model = models.get(key);
      if (!model) {
        model = sculpt(t.type, t.level, kit, t.specialization,royal);
        models.set(key, model);
      }
      let item = live.get(t.id);
      if (item?.key !== key) {
        if (item) group.remove(item.base);
        const base = mesh(model.base);
        const crown = model.crown ? mesh(model.crown) : undefined;
        if (crown) base.add(crown);
        group.add(base);
        item = { key, base, crown, landed: item?.landed ?? now };
        live.set(t.id, item);
      }
      const u = Math.min(1, (now - item.landed) / 300);
      const height =
        u < 0.6
          ? 0.38 * (1 - (u / 0.6) ** 2)
          : 0.06 * Math.sin((Math.PI * (u - 0.6)) / 0.4);
      const squash = 0.12 * Math.max(0, 1 - Math.abs(u - 0.6) * 5);
      item.base.scale.set(1 + squash, 1 - squash, 1 + squash);
      item.base.position.set(t.col + 0.5, height, t.row + 0.5);
      const top = item.crown;
      if (!top) continue;
      if (model.siege) {
        const target = t.target && s.enemies.find(e => e.id === t.target);
        if (target) top.rotation.y = Math.atan2(target.x - t.x, target.y - t.y);
        const recoil = -0.084 * t.attackAnim;
        top.position.set(
          Math.sin(top.rotation.y) * recoil,
          0,
          Math.cos(top.rotation.y) * recoil
        );
      } else {
        top.rotation.y = time * 0.78 + t.col;
        top.position.y =
          0.021 * Math.sin(time * 3 + t.row) + 0.054 * t.attackAnim;
      }
    }
  }
  function dispose() {
    disposed = true;
    kit?.forEach(g => g.dispose());
    for (const m of models.values()) {
      m.base.dispose();
      m.crown?.dispose();
    }
    glass.dispose();
    material.dispose();
    group.clear();
    models.clear();
    live.clear();
  }
  return { group, update, dispose };
}
