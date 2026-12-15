import * as T from "three";
import { CELL_SIZE as C, DIFFICULTY_MULTIPLIERS } from "./constants";
import type { GameEngineState } from "./engine";

type Spark = (
  x: number,
  z: number,
  h: number,
  r: number,
  color: string
) => void;
type Shine = (
  x: number,
  h: number,
  z: number,
  color: number,
  intensity: number
) => void;

export function palaceDamage(s: GameEngineState) {
  const initial = s.trial ? 1 : DIFFICULTY_MULTIPLIERS[s.difficulty].lives;
  return 1 - Math.min(1, s.stats.lives / initial);
}

// One batch for townsfolk, fragments of masonry and smoke.
export function createCourt() {
  const mesh = new T.InstancedMesh(
    new T.DodecahedronGeometry(1),
    new T.MeshLambertMaterial({ flatShading: true }),
    160
  );
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const matrix = new T.Matrix4(),
    color = new T.Color();
  function piece(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint: number
  ) {
    matrix.makeScale(w, h, d).setPosition(x, y, z);
    mesh.setMatrixAt(mesh.count, matrix);
    mesh.setColorAt(mesh.count++, color.setHex(tint));
  }

  function update(
    s: GameEngineState,
    time: number,
    reduced: boolean,
    spark: Spark,
    shine: Shine
  ) {
    mesh.count = 0;
    const gate = s.waypoints[s.waypoints.length - 1][1] + 0.5;
    const age = s.breach ? (3200 - s.breach.left) * 0.001 : Infinity;
    const damage = palaceDamage(s);
    const t = reduced ? 0 : time;
    // Walk the approach in pairs, then scatter to either side of the road.
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1;
      const phase = i * 2.56 + t * 0.84;
      const escape = reduced
        ? 0
        : Math.max(0, Math.min(1, (age - i * 0.06) * 1.15, (3.2 - age) * 0.69));
      const stride = Math.sin(phase * 8 + escape * 24);
      const x =
        17.6 -
        Math.floor(i / 2) * 0.63 +
        0.26 * Math.sin(phase) -
        escape * (0.4 + i * 0.13);
      const z =
        gate +
        side *
          (0.53 + 0.09 * Math.cos(phase) + escape * (1.3 + (i % 3) * 0.32));
      if (
        z < 0.1 ||
        z > 11.9 ||
        s.towerCells.has(Math.floor(x) + "," + Math.floor(z))
      )
        continue;
      const y = 0.05 + Math.abs(stride) * (0.024 + 0.04 * escape);
      for (const foot of [-1, 1])
        piece(
          x + foot * stride * 0.071,
          y + 0.063,
          z + foot * 0.048,
          0.048,
          0.084,
          0.05,
          0x482e24
        );
      piece(
        x,
        y + 0.17,
        z,
        0.103,
        0.128,
        0.117,
        [0xee8256, 0x26ac98, 0x396cb2, 0xa8445d, 0xffc644, 0x65a1d3][i]
      );
      piece(x, y + 0.31, z, 0.089, 0.096, 0.089, i % 3 ? 0xffc38b : 0xb66c41);
      piece(x, y + 0.38, z, 0.112, 0.075, 0.113, i % 2 ? 0x6a381c : 0xffda75);
    }
    if (age < 0.78 && !reduced) {
      const u = age / 0.78;
      shine(17.94, 0.77, gate, 0xff5416, 5 * (1 - u));
      for (let i = 0; i < 24; i++) {
        const a = i * 2.4,
          r = u * (1.1 + (i % 5) * 0.35);
        const x = 18.03 - r * Math.abs(Math.cos(a)),
          z = gate + r * Math.sin(a);
        const y = 0.08 + (1 - u) * (0.7 + u * (2 + (i % 7)));
        const size = (1 - u) * (0.06 + (i % 4) * 0.03);
        piece(x, y, z, size, size * 0.7, size, i % 2 ? 0x73564b : 0xc7af91);
        spark(x * C, z * C, y + 0.13, size * 0.6, "#ffbe4e");
      }
    }
    const fires = damage === 0 ? 0 : Math.ceil(damage * 4);
    for (let i = 0; i < fires; i++) {
      const x = i < 2 ? 18.06 : 19.6,
        z = gate + (i % 2 ? 1 : -1) * 1.29,
        y = i < 2 ? 1.16 : 1.7;
      shine(x, y + 0.3, z, 0xff6712, 2.1 + 0.5 * Math.sin(11 * t + i));
      for (let j = 0; j < 12; j++) {
        const u = (t * 1.52 + j / 12 + i * 0.39) % 1;
        const dx = Math.sin(j * 7 + t * 3) * 0.17;
        spark(
          (x + dx) * C,
          (z + 0.13 * Math.cos(j * 4)) * C,
          y + u * 0.84,
          0.18 * (1 - u),
          u > 0.43 ? "#ff591d" : "#ffbe35"
        );
        if (j % 2 === 0) {
          const v = (t * 0.53 + j / 12 + i * 0.31) % 1;
          const r = 0.16 + 0.12 * Math.sin(v * Math.PI) - 0.14 * v;
          piece(
            x + dx - v * 0.58,
            y + 0.63 + v * 1.95,
            z + 0.1 * Math.sin(j),
            r,
            r * 1.3,
            r,
            v < 0.46 ? 0x473939 : 0x877873
          );
        }
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  return {
    mesh,
    update,
    dispose() {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    },
  };
}
