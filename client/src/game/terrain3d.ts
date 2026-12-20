import * as THREE from "three";
import type { GameEngineState } from "./engine";
import { GRID_COLS as W, GRID_ROWS as H } from "./constants";

// Meadow, deep grass, highlights, trail, bank, pine tips, sea.
const themes = {
  serpentine: [
    "#769b55",
    "#204f41",
    "#c7dc68",
    "#e7b879",
    "#936443",
    "#57925e",
    "#146989",
  ],
  crossroads: [
    "#abb451",
    "#59632b",
    "#ffe174",
    "#e1b98e",
    "#8b6042",
    "#f49a39",
    "#206577",
  ],
  spiral: [
    "#68a38c",
    "#285654",
    "#bfeab4",
    "#cac3a9",
    "#71665c",
    "#62ccc3",
    "#154e70",
  ],
  maze: [
    "#c69351",
    "#804031",
    "#ffcd66",
    "#edc68b",
    "#994e32",
    "#de5236",
    "#46334a",
  ],
  starfall: [
    "#8ec7b5",
    "#485982",
    "#f0ffff",
    "#c0ac99",
    "#635664",
    "#e3faff",
    "#224b78",
  ],
  gauntlet: [
    "#a2cbd4",
    "#416183",
    "#f0ffff",
    "#c0ac99",
    "#635664",
    "#e3faff",
    "#224b78",
  ],
};

// Each tier has uneven, drooping branch tips and a recessed underside.
// One shared mesh keeps the entire forest in a single instanced draw.
function firCrown() {
  const vertices: number[] = [],
    colors: number[] = [];
  const vertex = (x: number, y: number, z: number, l: number) => {
    vertices.push(x, y, z);
    colors.push(l * (0.68 + y * 0.45), l, l * 0.88 + 0.09);
  };
  for (let tier = 0; tier < 5; tier++) {
    const base = 0.08 + tier * 0.155,
      radius = 1 - tier * 0.147;
    const rim = (i: number) => {
      const a = (i * Math.PI) / 7 + tier * 1.61;
      const length = radius * (i % 2 ? 0.51 : 0.9 + 0.15 * Math.cos(3 * a));
      vertex(
        Math.cos(a) * length + 0.1 * base,
        base + (i % 2 ? 0.085 : 0.036 * Math.sin(5 * a)),
        Math.sin(a) * length,
        (i % 2 ? 0.43 : 0.84) + tier * 0.14
      );
    };
    for (let i = 0; i < 14; i++) {
      rim(i + 1);
      rim(i);
      vertex(0.1 * base, base + 0.32, 0, tier === 4 ? 1.9 : 0.64);
      rim(i);
      rim(i + 1);
      vertex(0.1 * base, base - 0.05, 0, 0.23);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

export function terrain3d(s: GameEngineState, surrounding = true): THREE.Group {
  const group = new THREE.Group();
  const [grass, shade, light, road, bank, crown] = themes[s.mapId];
  let seed = 311 + s.pathCells.size;
  const rand = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const jitter = () => rand() - 0.5;
  const canvas = document.createElement("canvas");
  const scale = surrounding ? 128 : 64;
  canvas.width = W * scale;
  canvas.height = H * scale;
  const c = canvas.getContext("2d")!;
  c.scale(scale, scale);
  function dab(
    x: number,
    z: number,
    w: number,
    h: number,
    color: string,
    angle = 0
  ) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, z, w, h, angle, 0, Math.PI * 2);
    c.fill();
  }
  function halo(x: number, z: number, r: number, color: string) {
    const gradient = c.createRadialGradient(x, z, 0, x, z, r);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, color.slice(0, 7) + "00");
    c.fillStyle = gradient;
    c.fillRect(x - r, z - r, r * 2, r * 2);
  }
  c.fillStyle = grass;
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < 240; i++)
    halo(
      rand() * W,
      rand() * H,
      0.5 + rand() * 2,
      (rand() < 0.46 ? shade : light) + "53"
    );
  for (let i = 0; i < 9500; i++) {
    const x = rand() * W,
      z = rand() * H;
    const ink = rand() < 0.5 ? shade : light;
    dab(x, z, 0.04 + rand() * 0.18, 0.02 + rand() * 0.06, ink + "21", jitter());
    if (i % 3 === 0)
      for (let k = -1; k <= 1; k++)
        dab(
          x + k * 0.033,
          z + rand() * 0.04,
          0.013,
          0.025 + rand() * 0.04,
          ink + "76",
          k * 0.53
        );
  }
  for (let x = 0; x <= W; x++)
    for (let z = 0; z <= H; z++) {
      if (x === 0 || x === W || z === 0 || z === H)
        halo(x, z, 1.48, shade + "af");
      for (const sign of [-1, 1]) {
        c.fillStyle = "#274b392d";
        c.fillRect(x, z, 0.018, 0.115 * sign);
        c.fillRect(x, z, 0.115 * sign, 0.018);
      }
    }

  // Paint the whole route in passes so crossings have no seams.
  const points = s.waypoints.map(([x, z]) => [x + 0.5, z + 0.5]);
  points[0][0] = 0;
  points[points.length - 1][0] = W;
  const path = new Path2D();
  path.moveTo(...(points[0] as [number, number]));
  for (let i = 1; i < points.length - 1; i++) {
    const [x, z] = points[i];
    const toward = (n: number): [number, number] => [
      x + 0.39 * Math.sign(points[n][0] - x),
      z + 0.39 * Math.sign(points[n][1] - z),
    ];
    path.lineTo(...toward(i - 1));
    path.quadraticCurveTo(x, z, ...toward(i + 1));
  }
  path.lineTo(W, points[points.length - 1][1]);
  c.lineCap = "round";
  c.lineJoin = "round";
  function trail(width: number, color: string) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke(path);
  }
  trail(1.17, shade + "50");
  trail(1.05, shade + "aa");
  trail(0.98, bank);
  trail(0.89, road);
  trail(0.8, "#fff4c92a");
  trail(0.62, "#fff3c927");
  for (const cell of s.pathCells) {
    const [col, row] = cell.split(",").map(Number);
    for (let i = 0; i < 75; i++) {
      const x = col + 0.5 + jitter() * 1.14,
        z = row + 0.5 + jitter() * 1.14;
      c.lineWidth = 0.82;
      if (c.isPointInStroke(path, x * scale, z * scale)) {
        dab(
          x,
          z,
          0.012 + rand() * 0.071,
          0.009 + rand() * 0.031,
          rand() < 0.55 ? bank + "34" : "#fff4cc70",
          jitter()
        );
      } else {
        c.lineWidth = 1.09;
        if (c.isPointInStroke(path, x * scale, z * scale))
          dab(
            x,
            z,
            0.02 + rand() * 0.05,
            0.03,
            rand() < 0.5 ? road : bank + "98",
            jitter()
          );
      }
    }
  }

  // Staggered dressed stone, clipped to the same continuous route as the border.
  const paving = document.createElement("canvas");
  paving.width = canvas.width;
  paving.height = canvas.height;
  const pc = paving.getContext("2d")!;
  pc.scale(scale, scale);
  pc.fillStyle = "#856951";
  pc.fillRect(0, 0, W, H);
  let stoneSeed = 317;
  const stoneRand = () =>
    (stoneSeed = Math.imul(stoneSeed, 16807) >>> 0) / 4294967296;
  for (let j = 0; j < 96; j++) {
    const z = j / 8;
    for (let x = -stoneRand() * 0.22; x < W; ) {
      const w = 0.145 + stoneRand() * 0.16;
      pc.fillStyle =
        "hsl(" +
        (29 + stoneRand() * 8) +
        " 32% " +
        (61 + stoneRand() * 13) +
        "%)";
      pc.beginPath();
      pc.roundRect(x, z, w - 0.009, 0.115, 0.018 + stoneRand() * 0.021);
      pc.fill();
      pc.fillStyle = "#ffefc790";
      pc.fillRect(x + 0.026, z + 0.008, w - 0.062, 0.012);
      pc.fillStyle = "#5235264a";
      pc.fillRect(x + 0.021, z + 0.097, w - 0.053, 0.014);
      x += w;
    }
  }
  // Water stains and fractures, masked to the actual paved route.
  for (const cell of s.pathCells) {
    const [cx, cz] = cell.split(",").map(Number);
    const x = cx + stoneRand(),
      z = cz + stoneRand();
    const stain = pc.createRadialGradient(x, z, 0, x, z, 0.47);
    stain.addColorStop(0, "#24354066");
    stain.addColorStop(1, "#1d212000");
    pc.fillStyle = stain;
    pc.fillRect(x - 0.47, z - 0.47, 0.94, 0.94);
    pc.beginPath();
    pc.moveTo(x, z);
    for (let k = 1; k <= 5; k++)
      pc.lineTo(x + 0.046 * k, z + 0.09 * stoneRand() - 0.036 * k);
    pc.lineWidth = 0.011;
    pc.strokeStyle = "#352924a6";
    pc.stroke();
  }
  pc.globalCompositeOperation = "destination-in";
  pc.lineWidth = 0.83;
  pc.lineJoin = "round";
  pc.stroke(path);
  c.drawImage(paving, 0, 0, W, H);
  paving.width = paving.height = 1;
  trail(0.54, "#e8b97435");
  // Broken moss along the two verges. Clip the center out before laying
  // the texture down so the path stays readable from overhead.
  for (const cell of s.pathCells) {
    const [col, row] = cell.split(",").map(Number);
    for (let i = 0; i < 36; i++) {
      const x = col - 0.3 + stoneRand() * 1.6,
        z = row - 0.3 + stoneRand() * 1.6;
      c.lineWidth = 0.79;
      if (c.isPointInStroke(path, x * scale, z * scale)) continue;
      dab(
        x,
        z,
        0.025 + stoneRand() * 0.076,
        0.015 + stoneRand() * 0.045,
        i % 4 === 0 ? light + "a0" : shade + "88",
        stoneRand() * 3
      );
    }
  }
  // Bake a small mottled tile into the albedo and bump map once per map.
  const grain = document.createElement("canvas");
  grain.width = grain.height = 192;
  const gc = grain.getContext("2d")!;
  const pixels = gc.createImageData(192, 192);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const v = stoneRand() * 255;
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = v;
    pixels.data[i + 3] = 255;
  }
  gc.putImageData(pixels, 0, 0);
  c.save();
  c.resetTransform();
  c.globalCompositeOperation = "soft-light";
  c.globalAlpha = 0.23;
  c.fillStyle = c.createPattern(grain, "repeat")!;
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.restore();
  // Batch the scenery by primitive. The matrix and tint vary per instance.
  const shapes = {
    fir: firCrown(),
    rock: new THREE.DodecahedronGeometry(1),
    pine: new THREE.ConeGeometry(1, 1, 8),
    pillar: new THREE.CylinderGeometry(0.88, 1, 1, 8),
    jewel: new THREE.OctahedronGeometry(1),
    ring: new THREE.TorusGeometry(1, 0.066, 6, 36).rotateX(-Math.PI / 2),
    block: new THREE.BoxGeometry(),
  };
  // Bake cool undersides and sunlit tips into the shared geometry.
  for (const kind of ["rock", "pine"] as const) {
    const geometry = shapes[kind];
    const pos = geometry.getAttribute("position");
    const colors = [];
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const height = kind === "pine" ? y + 0.5 : (y + 1) / 2;
      const facet = Math.cos(5 * Math.atan2(pos.getZ(i), pos.getX(i))) * 0.055;
      const light = 0.56 + 0.59 * height + facet;
      colors.push(
        light * (0.84 + 0.26 * height),
        light,
        light + 0.13 * (1 - height)
      );
    }
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  }
  type Shape = keyof typeof shapes;
  const batches = new Map<
    Shape,
    { matrix: THREE.Matrix4; color: THREE.Color }[]
  >();
  const pose = new THREE.Object3D();
  function put(
    shape: Shape,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    yaw = 0,
    tone = 1,
    roll = 0,
    pitch = 0
  ) {
    pose.position.set(x, y, z);
    pose.scale.set(w, h, d);
    pose.rotation.set(pitch, yaw, roll, "YXZ");
    pose.updateMatrix();
    if (!batches.has(shape)) batches.set(shape, []);
    batches.get(shape)!.push({
      matrix: pose.matrix.clone(),
      color: new THREE.Color(color).multiplyScalar(tone),
    });
  }
  put("block", W / 2, -0.65, H / 2, W, 1.26, H, "#514052");
  put("block", W / 2, -0.1, H / 2, W + 0.01, 0.17, H + 0.01, shade);

  // Each district extends beyond the playable grid, leaving every build cell free.
  const ridge = {
    serpentine: 10,
    crossroads: 6,
    maze: 13,
    spiral: 4,
    gauntlet: 11,
    starfall: 8,
  }[s.mapId];
  const stone = "#857b72",
    trim = "#c5b197",
    timber = "#553433",
    tile = "#733a33";
  function part(
    shape: Shape,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    roll = 0,
    pitch = 0,
    tone = 1
  ) {
    put(shape, ridge + x, y, z - 1.22, w, h, d, color, 0, tone, roll, pitch);
  }
  for (let i = -2; i <= 2; i++) {
    const depth = 1.6 - Math.abs(i) * 0.21;
    part("rock", i * 0.81, -1.08, 0.12, 0.99, 1.07, depth, stone);
    part("rock", i * 0.81, -0.24, 0.12, 1, 0.31, depth, grass);
    part("jewel", i * 0.81, -1.34, -0.24, 0.78, depth, 0.79, "#4b4654");
  }
  function turret(x: number, height: number, roof: string) {
    part("pillar", x, height * 0.5, 0, 0.48, height, 0.48, trim);
    part("pillar", x, height, 0, 0.54, 0.14, 0.54, timber);
    part("pine", x, height + 0.42, 0, 0.69, 0.88, 0.69, roof);
    part("jewel", x, height + 0.88, 0, 0.07, 0.14, 0.07, "#ffd486", 0, 0, 2);
    for (const dx of [-0.18, 0.18])
      part(
        "block",
        x + dx,
        height - 0.39,
        0.402,
        0.1,
        0.29,
        0.075,
        "#ffb440",
        0,
        0,
        2
      );
  }
  switch (s.mapId) {
    case "serpentine":
      // The last working mill above the drowned village.
      turret(0, 1.96, tile);
      for (let i = 0; i < 4; i++) {
        const a = 0.48 + (i * Math.PI) / 2;
        part(
          "block",
          -0.61 * Math.sin(a),
          1.69 + 0.61 * Math.cos(a),
          0.65,
          0.061,
          1.33,
          0.08,
          timber,
          a
        );
        part(
          "block",
          -0.92 * Math.sin(a) + 0.14 * Math.cos(a),
          1.69 + 0.92 * Math.cos(a) + 0.14 * Math.sin(a),
          0.65,
          0.24,
          0.79,
          0.042,
          "#f8dcaa",
          a
        );
      }
      part(
        "pillar",
        0,
        1.69,
        0.65,
        0.14,
        0.26,
        0.14,
        "#be7938",
        0,
        Math.PI / 2
      );
      for (const x of [-1.48, 1.46]) {
        part("block", x, 0.29, 0, 0.89, 0.63, 0.61, trim);
        for (const sign of [-1, 1])
          part(
            "block",
            x + sign * 0.26,
            0.76,
            0,
            0.67,
            0.095,
            0.85,
            tile,
            -sign * 0.68
          );
        part("block", x, 0.28, 0.317, 0.21, 0.4, 0.04, timber);
      }
      break;
    case "crossroads":
      // The ferry landing, with two moored skiffs and folded lateen sails.
      for (let i = -7; i <= 7; i++)
        part("block", i * 0.28, 0.12, 0, 0.26, 0.12, 0.89, "#956035");
      for (const x of [-1, 1]) {
        part("rock", x, 0.32, -0.59, 0.95, 0.26, 0.42, timber);
        part("pillar", x, 0.99, -0.59, 0.045, 1.92, 0.045, timber);
        for (let j = 0; j < 6; j++)
          part(
            "block",
            x + 0.07 * j,
            0.72 + j * 0.1,
            -0.62,
            0.15,
            1.1 - j * 0.18,
            0.061,
            x > 0 ? "#c05037" : "#f1d9b4"
          );
        part("block", x - 0.2, 1.84, -0.59, 0.42, 0.18, 0.04, "#d59548");
      }
      break;
    case "starfall":
      // Astrolabe in the ruined abbey.
      for (const x of [-1.57, 1.57]) turret(x, 1.28, "#365589");
      part("pillar", 0, 0.31, 0, 0.56, 0.62, 0.56, stone);
      for (const a of [-0.62, 0.62])
        part("ring", 0, 1.59, 0, 1, 1, 1, "#ddb569", a, 1.08, 1.45);
      part("jewel", 0, 1.59, 0, 0.39, 0.85, 0.39, "#7ffbff", 0, 0, 3);
      break;
    case "maze":
      for (let i = 0; i < 9; i++) {
        const a = (2 * Math.PI * i) / 9;
        part(
          "block",
          1.64 * Math.sin(a),
          0.58,
          0.7 * Math.cos(a),
          0.33,
          1.2 + 0.41 * Math.sin(i * 7),
          0.44,
          stone,
          0.09 * Math.sin(i)
        );
      }
      part("pillar", 0, 0.23, 0, 0.76, 0.45, 0.76, trim);
      part("rock", 0, 0.52, 0, 0.6, 0.18, 0.6, "#693227");
      for (let i = 0; i < 7; i++)
        part(
          "jewel",
          Math.cos(i) * 0.27,
          0.88,
          Math.sin(i) * 0.23,
          0.13,
          0.56 + 0.25 * Math.cos(i),
          0.13,
          "#ff8031",
          Math.cos(i) * 0.29,
          0,
          2
        );
      break;
    case "spiral":
      for (let i = -3; i <= 3; i++)
        part(
          "rock",
          i * 0.53,
          0.38,
          -0.42,
          0.75,
          1.61 - 0.31 * Math.abs(i),
          0.74,
          "#504957"
        );
      part("block", 0, 0.54, 0.37, 1.13, 1.15, 0.09, "#201c26");
      for (const sign of [-1, 1]) {
        part(
          "block",
          sign * 0.6,
          0.57,
          0.47,
          0.2,
          1.4,
          0.17,
          timber,
          sign * 0.13
        );
        for (let j = 0; j < 3; j++)
          part(
            "jewel",
            sign * (1.19 + j * 0.23),
            0.46,
            0.26,
            0.23,
            0.9 - j * 0.13,
            0.24,
            "#63d6be",
            -sign * 0.27 * j,
            0,
            1.43
          );
      }
      part("block", 0, 1.21, 0.47, 1.63, 0.19, 0.24, "#9e6741");
      break;
    case "gauntlet":
      for (const x of [-1.36, 1.36]) turret(x, 2.42, "#364352");
      part("block", 0, 0.78, 0, 2.31, 1.54, 0.61, stone);
      for (let i = -2; i <= 2; i++)
        part("block", i * 0.43, 1.68, 0, 0.25, 0.29, 0.52, trim);
      part("block", 0, 0.64, 0.33, 1.25, 1.3, 0.07, timber);
      for (let i = -3; i <= 3; i++)
        part("block", i * 0.17, 0.64, 0.39, 0.055, 1.3, 0.07, "#212031");
      break;
  }
  // Offshore outcrops frame the island on ultrawide and portrait screens.
  // A separate sequence preserves the level's existing terrain seed.
  let seedOffshore = 437;
  const offshore = () =>
    (seedOffshore = (Math.imul(seedOffshore, 1664525) + 1013904223) >>> 0) /
    4294967296;
  if (surrounding)
    for (const [x, z] of [
      [-10, 4],
      [29, 1],
      [11, -9],
      [0, 19],
      [10, 20],
      [20, 20],
      [-5, 1],
      [-7, 8],
      [-3.8, 11.6],
      [22, 3.5],
      [25, 7],
      [22.6, 11],
      [3, -5.6],
      [14, -6.2],
      [5, 24.7],
      [16, 25.5],
    ]) {
      const radius = 1.55 + offshore() * 0.8;
      const yaw = offshore() * Math.PI;
      put("rock", x, -1.66, z, radius, 1.34, radius * 0.77, "#544956", yaw);
      // Crags taper toward the cloud layer, with hanging roots and moss shelves.
      for (let i = 0; i < 9; i++) {
        const a = yaw + i * 2.4,
          r = radius * (0.45 + offshore() * 0.46);
        const px = x + r * Math.cos(a),
          pz = z + r * Math.sin(a) * 0.83;
        const size = 0.38 + offshore() * 0.42;
        put(
          "jewel",
          px,
          -1.65,
          pz,
          size,
          1 + offshore() * 1.65,
          size * 0.83,
          "#50475a",
          a
        );
        put("rock", px, -1.23, pz, size, 0.54, size * 0.91, "#786e69", a);
        put("rock", px, -0.84, pz, size, 0.26, size * 0.92, shade, a);
        put(
          "jewel",
          px + size * 0.8 * Math.cos(a),
          -1.18,
          pz + size * 0.8 * Math.sin(a),
          0.074,
          0.44 + offshore() * 0.55,
          0.091,
          "#354934",
          a
        );
      }
      const ruin = offshore() < 0.38;
      const bellTower = x === -3.8;
      if (bellTower) {
        put("block", x, 0.04, z, 1.04, 1.38, 1.04, "#8c7661");
        put("block", x, 0.68, z, 1.21, 0.16, 1.21, "#dcb27b");
        put("block", x, 1.54, z, 1.21, 0.16, 1.21, "#64332a");
        put("pine", x, 1.87, z, 0.94, 0.63, 0.94, "#832722", Math.PI / 8);
        put("jewel", x, 2.23, z, 0.08, 0.17, 0.08, "#ffcd50", 0, 1.8);
        for (const dx of [-0.44, 0.44])
          for (const dz of [-0.44, 0.44])
            put("pillar", x + dx, 1.1, z + dz, 0.104, 0.79, 0.104, "#ccae81");
        for (const sign of [-1, 1]) {
          put(
            "block",
            x + 0.522 * sign,
            0.26,
            z,
            0.042,
            0.47,
            0.22,
            "#ffa33c",
            0,
            3
          );
          put(
            "block",
            x,
            0.26,
            z + 0.522 * sign,
            0.22,
            0.47,
            0.042,
            "#ffa33c",
            0,
            3
          );
        }
        put("pillar", x, 1.17, z, 0.254, 0.48, 0.254, "#ffae39", 0, 1.8);
        put("pillar", x, 0.96, z, 0.34, 0.12, 0.34, "#ffc05a", 0, 1.8);
        put("rock", x, 0.865, z, 0.095, 0.11, 0.095, "#ffd761");
      } else if (ruin) {
        for (const dx of [-0.5, 0.5]) {
          put("block", x + dx, 0.12, z, 0.32, 1.43, 0.4, "#877d74", 0);
          put("block", x + dx, 0.76, z, 0.42, 0.16, 0.49, "#bca887");
          put("block", x + dx * 0.73, 0.95, z, 0.45, 0.26, 0.39, "#938a79");
          put("rock", x + dx, 0.96, z, 0.33, 0.124, 0.26, shade);
        }
        put("block", x, 1.13, z, 0.47, 0.32, 0.43, "#b1a391");
        put("jewel", x, 0.56, z, 0.085, 0.19, 0.085, "#6cecff", 0, 2.5);
      }
      put("rock", x, -0.99, z, radius * 1.07, 0.52, radius * 0.82, shade);
      put("rock", x, -0.8, z, radius * 1.06, 0.4, radius * 0.8, grass);
      for (let j = 0; j < 11; j++) {
        const dx = x + (offshore() - 0.5) * 3,
          dz = z + (offshore() - 0.5) * 1.85;
        const r = 0.28 + offshore() * 0.55;

        put("rock", dx, -1.19, dz, r, r * 0.93, r * 0.88, "#5c6774");
        if (j % 3 === 0) {
          put(
            "rock",
            dx,
            -1.02 + r * 0.46,
            dz,
            r * 0.9,
            r * 0.32,
            r * 0.76,
            grass
          );
          if (!bellTower && (!ruin || Math.abs(dx - x) > 0.81))
            pine(dx, dz, 0.65 + offshore() * 1.6, -0.51, offshore);
        }
      }
    }
  function pine(x: number, z: number, h: number, base = 0, random = rand) {
    const angle = random() * 6.28;
    const tone = 0.81 + random() * 0.43;
    const w = h * (0.23 + 0.097 * Math.sin(angle * 4));
    const foliage = Math.cos(angle) > 0.57 ? crown : shade;
    put(
      "pillar",
      x,
      base + h * 0.19,
      z,
      h * 0.045,
      h * 0.48,
      h * 0.045,
      "#573a30"
    );
    if (Math.cos(angle * 3) > 0.43 && h > 0.7) {
      // Gnarled broadleaf with uneven fork heights and a windward crown.
      for (const dir of [-1, 1]) {
        const r = h * 0.16 * dir;
        put(
          "pillar",
          x + r * 0.5,
          base + h * 0.43,
          z,
          0.043 * h,
          0.36 * h,
          0.042 * h,
          "#634535",
          angle,
          1,
          -dir * 0.52
        );
        put(
          "rock",
          x + r * Math.cos(angle),
          base + h * (0.63 + 0.08 * dir),
          z - r * Math.sin(angle),
          h * 0.24,
          h * 0.27,
          h * 0.27,
          foliage,
          angle,
          tone
        );
      }
      put(
        "rock",
        x + h * 0.06,
        base + h * 0.86,
        z,
        h * 0.26,
        h * 0.23,
        h * 0.24,
        crown,
        angle,
        tone
      );
      return;
    }
    put(
      "fir",
      x,
      base + h * 0.16,
      z,
      w,
      h * 0.88,
      w * 0.94,
      foliage,
      angle,
      tone,
      0.13 * Math.cos(angle * 5)
    );
  }
  for (let side = 0; side < 4; side++) {
    const length = side < 2 ? W : H;
    for (let t = 0.06; t < length; t += 0.34 + rand() * 0.25) {
      const x = side < 2 ? t : side === 2 ? 0 : W;
      const z = side < 2 ? side * H : t;
      const gap =
        side >= 2 &&
        Math.abs(z - points[side === 2 ? 0 : points.length - 1][1]) < 0.91;
      const radius = 0.39 + rand() * 0.19;
      put(
        "pillar",
        x,
        -0.79,
        z,
        radius,
        1.16 + rand() * 0.27,
        radius,
        rand() < 0.5 ? "#645767" : "#77625b",
        rand(),
        0.74 + rand() * 0.45
      );
      put(
        "rock",
        x,
        -1.19,
        z,
        radius + 0.17,
        0.32 + 0.2 * Math.sin(t * 3),
        radius + 0.17,
        "#766759",
        rand()
      );
      if (Math.sin(t * 7) > -0.28) {
        put(
          "jewel",
          x,
          -1.46,
          z,
          radius * 0.82,
          0.83 + 0.54 * Math.cos(t * 3),
          radius * 0.92,
          "#534d5f",
          t
        );
        put(
          "jewel",
          x + (side === 2 ? -0.41 : side === 3 ? 0.41 : 0),
          -0.35,
          z + (side === 0 ? -0.41 : side === 1 ? 0.41 : 0),
          0.13,
          0.37 + 0.22 * Math.sin(t * 5),
          0.122,
          shade,
          t
        );
      }
      if (
        gap ||
        (side === 3 && Math.abs(z - points[points.length - 1][1]) < 1.92)
      )
        continue;
      put(
        "rock",
        x,
        -0.12,
        z,
        radius,
        0.2 + rand() * 0.13,
        radius,
        shade,
        rand(),
        1 + rand() * 0.45
      );
      if (side === 0 && Math.abs(x - ridge) < 2.13) continue;
      if (rand() < 0.61)
        pine(
          x + (side === 2 ? -0.19 : side === 3 ? 0.19 : 0),
          z + (side === 0 ? -0.23 : side === 1 ? 0.34 : 0),
          (0.68 + rand() * 1.03) * (side === 1 ? 0.53 : 1)
        );
      else
        put(
          "rock",
          x,
          0.08,
          z,
          0.28,
          0.14 + rand() * 0.25,
          0.23,
          "#999288",
          rand()
        );
    }
  }
  for (let x = 1; x < W; x++)
    for (let z = 1; z < H; z++) {
      if (rand() < 0.51) continue;
      const nearRoad = [0, -1].some(dx =>
        [0, -1].some(dz => s.pathCells.has(`${x + dx},${z + dz}`))
      );
      if (nearRoad && rand() < 0.4) continue;
      halo(x, z, 0.36, shade + "af");
      const flowers = rand() < 0.47;
      for (let i = 0; i < 5; i++) {
        const px = x + jitter() * 0.32,
          pz = z + jitter() * 0.28;
        put(
          "jewel",
          px,
          0.056,
          pz,
          0.045,
          0.07 + rand() * 0.1,
          0.055,
          i % 2 ? shade : light,
          rand()
        );
        if (flowers && i % 2)
          put(
            "rock",
            px,
            0.16,
            pz,
            0.053,
            0.043,
            0.053,
            i === 1 ? "#fff2cc" : "#ffad3d"
          );
      }
    }
  for (const cell of s.powerSpots) {
    const [x, z] = cell.split(",").map(n => Number(n) + 0.5);
    halo(x, z, 0.71, "#3bffedcc");
    put("pillar", x, 0.01, z, 0.43, 0.035, 0.43, "#216461");
    put("ring", x, 0.045, z, 0.357, 0.357, 0.357, "#75fffb", 0, 1.65);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      put(
        "jewel",
        x + 0.38 * Math.cos(a),
        0.06,
        z + 0.38 * Math.sin(a),
        0.067,
        0.063,
        0.067,
        "#ffdd60"
      );
    }
    put("jewel", x, 0.06, z, 0.145, 0.075, 0.235, "#fff5a2", 0, 1.75);
  }
  for (const end of [false, true]) {
    const x = end ? W - 0.4 : 0.4,
      z = points[end ? points.length - 1 : 0][1];
    const glow = end ? "#54deff" : "#ff503d";
    halo(x, z, 0.98, glow + "ee");
    put("pillar", x, 0.012, z, 0.55, 0.05, 0.55, end ? "#1d496c" : "#622039");
    put("ring", x, 0.057, z, 0.45, 0.45, 0.45, glow, 0, 1.8);
    for (const sign of [-1, 1]) {
      const pz = z + sign * 0.56;
      put("pillar", x, 0.31, pz, 0.175, 0.66, 0.175, "#383147");
      for (const y of [0.1, 0.62])
        put("pillar", x, y, pz, 0.204, 0.092, 0.204, "#c59052");
      put("jewel", x, 0.864, pz, 0.142, 0.258, 0.142, glow, 0, 1.65);
      put(
        "block",
        x,
        0.061,
        z + 0.097 * sign,
        0.31,
        0.026,
        0.084,
        "#fff7d4",
        sign * 0.63
      );
    }
  }
  // The palace sits on a fortified spur beyond the last buildable square.
  const gate = points[points.length - 1][1];
  put("block", 19, -0.69, gate, 2.2, 1.34, 3.36, "#73645f");
  put("block", 19, -0.035, gate, 2.2, 0.09, 3.4, "#ccc1a3");
  for (const side of [-1, 1]) {
    const z = gate + side * 1.36;
    put("block", 19, 0.39, z, 1.8, 0.78, 0.24, "#d0bfa0");
    for (let i = 0; i < 6; i++)
      put("block", 18.18 + i * 0.31, 0.85, z, 0.16, 0.19, 0.25, "#f4e1c0");
    for (const x of [18.16, 19.79]) {
      const h = x > 19 ? 1.68 : 1.15;
      put("pillar", x, h / 2, z, 0.34, h, 0.34, "#ead8b9");
      for (const y of [0.12, h - 0.12, h])
        put("pillar", x, y, z, 0.39, 0.09, 0.39, "#ad9172");
      put("pine", x, h + 0.4, z, 0.44, 0.82, 0.44, "#305b90");
      put("jewel", x, h + 0.88, z, 0.06, 0.13, 0.06, "#ffce62");
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        put(
          "block",
          x + 0.29 * Math.sin(a),
          h - 0.34,
          z + 0.29 * Math.cos(a),
          0.076,
          0.235,
          0.05,
          "#493633",
          a
        );
        put(
          "block",
          x + 0.315 * Math.sin(a),
          h - 0.34,
          z + 0.315 * Math.cos(a),
          0.042,
          0.186,
          0.024,
          "#ffbb58",
          a,
          1.75
        );
      }
    }
  }
  const lights: number[][] = [];
  for (const [i, [x, z]] of points.entries()) {
    if (!i || i === points.length - 1) continue;
    const dx = Math.sign(points[i - 1][0] + points[i + 1][0] - 2 * x);
    const dz = Math.sign(points[i - 1][1] + points[i + 1][1] - 2 * z);
    const px = x - 0.39 * dx,
      pz = z - 0.39 * dz;
    put("pillar", px, 0.24, pz, 0.034, 0.48, 0.034, "#513929");
    put("pillar", px, 0.51, pz, 0.069, 0.14, 0.069, "#ffb549", 0, 2);
    put("pine", px, 0.633, pz, 0.104, 0.12, 0.104, "#473b33");
    put("pillar", px, 0.425, pz, 0.086, 0.038, 0.086, "#392f28");
    halo(px, pz, 0.66, "#ffbd5566");
    lights.push([px, 0.51, pz]);
  }
  group.userData.lamps = lights;
  const wet = document.createElement("canvas");
  wet.width = 720;
  wet.height = 480;
  const sheen = wet.getContext("2d")!;
  sheen.scale(40, 40);
  sheen.fillStyle = "black";
  sheen.fillRect(0, 0, W, H);
  sheen.strokeStyle = "#aaa";
  sheen.lineWidth = 0.8;
  sheen.lineJoin = "round";
  sheen.stroke(path);
  const gloss = new THREE.CanvasTexture(wet);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const surface = new THREE.Mesh(
    new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2),
    new THREE.MeshPhongMaterial({
      map: texture,
      bumpMap: texture,
      bumpScale: 0.022,
      specular: 0x52493e,
      specularMap: gloss,
      shininess: 19,
    })
  );
  surface.position.set(W / 2, 0, H / 2);
  group.userData.roadMaterial = surface.material;
  surface.receiveShadow = true;
  group.add(surface);
  // Append restoration stages to existing batches so building the settlement
  // only changes instance counts, without reallocating geometry or materials.
  const stages: Map<Shape, number>[] = [];
  const restored: Array<(level: number) => void> = [];
  const record = () =>
    stages.push(
      new Map([...batches].map(([shape, items]) => [shape, items.length]))
    );
  if (surrounding) {
    record();
    for (const side of [-1, 1]) {
      const x = -3.8 + side * 0.88,
        z = 11.89;
      put("block", x, -0.18, z, 0.63, 0.74, 0.68, "#d6af80");
      put(
        "pine",
        x,
        0.29,
        z,
        0.59,
        0.55,
        0.59,
        side < 0 ? "#713126" : "#1c635b",
        Math.PI / 8
      );
      put("block", x, -0.02, z + 0.35, 0.17, 0.2, 0.04, "#ffaf39", 0, 3);
      if (side === 1) {
        put("block", x, 0.29, z + 0.41, 0.27, 0.063, 0.03, "#ffead4");
        put("block", x, 0.29, z + 0.41, 0.063, 0.27, 0.03, "#ffead4");
      }
      record();
    }
    put("ring", -3.8, 2.28, 11.6, 0.78, 0.78, 0.78, "#ffbe46", 0, 2.3);
    put("jewel", -3.8, 2.64, 11.6, 0.16, 0.32, 0.16, "#ffe793", 0, 2.5);
    record();
  }
  group.userData.restore = (level: number) => {
    for (const update of restored) update(level);
  };
  for (const [shape, items] of batches) {
    const mesh = new THREE.InstancedMesh(
      shapes[shape],
      new THREE.MeshLambertMaterial({
        flatShading: true,
        vertexColors: shapes[shape].hasAttribute("color"),
      }),
      items.length
    );
    items.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color);
    });
    if (surrounding && stages[0].get(shape) !== items.length) {
      mesh.computeBoundingSphere();
      restored.push(level => {
        mesh.count = stages[level]?.get(shape) ?? 0;
      });
    }
    mesh.castShadow = shape !== "block" && shape !== "ring";
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
