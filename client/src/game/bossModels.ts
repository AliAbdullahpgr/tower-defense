import type { Enemy } from './types';

type Part = (
  color: number,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  pitch?: number,
  roll?: number
) => void;
const sides = [-1, 1],
  dark = 0x211529,
  ivory = 0xffefd0,
  gold = 0xffb423;
const { sin, cos, PI } = Math;

// All measurements are in the parent unit's local space, with the nose toward +Z.
// Use the shared instance writers so extra anatomy doesn't add material passes.
export function makeBossModels(box: Part, rock: Part, spike: Part, drum: Part) {
  function hydra(phase: number, time: number, adult: boolean) {
    const jade = 0x56ac28,
      lime = 0xcaff36,
      crest = 0xbc297c;
    if (!adult) {
      rock(jade, 0, 0.191, -0.051, 0.369, 0.366, 0.456);
    } else {
      rock(jade, 0, 0.322, -0.095, 0.814, 0.592, 0.92);
      for (let i = 0; i < 6; i++) {
        const x = 0.17 * sin(phase - i * 0.48),
          z = -0.39 - i * 0.109,
          d = 0.374 - i * 0.05;
        rock(jade, x, d * 0.46 + 0.035, z, d, d, 0.25);
        spike(lime, x, d + 0.072, z, 0.108, 0.174, 0.104, -0.55);
      }
      for (const s of sides) {
        for (const f of sides) {
          const step = s * f * sin(phase);
          rock(0x356734, 0.309 * s, 0.196, 0.235 * f, 0.252, 0.314, 0.27);
          rock(jade, 0.353 * s, 0.088 + 0.044 * step, 0.25 * f + 0.105 * step, 0.248, 0.142, 0.275);
          for (const k of sides)
            spike(
              ivory,
              0.352 * s + 0.048 * k,
              0.066 + 0.044 * step,
              0.25 * f + 0.132 + 0.105 * step,
              0.068,
              0.129,
              0.065,
              1.7
            );
        }
      }
    }
    // Three independent neck arcs. The outside heads reach farther forward.
    const spread = adult ? 1 : 0;
    for (let n = -spread; n <= spread; n++) {
      const sway = 0.06 * sin(2.4 * time + n * 2),
        bob = 0.045 * cos(3 * time + n * 2);
      const headY = (adult ? 1.035 : 0.613) - 0.217 * Math.abs(n) + bob,
        headX = n * 0.421 + sway,
        headZ = 0.221 + 0.183 * Math.abs(n) + 0.035 * sin(time * 2 + n);
      for (let i = 0; i < 6; i++) {
        const t = i / 6,
          x = n * 0.17 * (1 - t) + headX * t + n * 0.075 * sin(t * PI),
          y = 0.38 + (headY - 0.38) * t,
          z = headZ * t - 0.139 * sin(t * PI),
          d = 0.29 - 0.097 * t;
        rock(jade, x, y, z, d, d + 0.062, d);
        rock(0x8ad847, x, y - 0.019, z + d * 0.399, d * 0.64, d * 0.64, 0.089);
        spike(crest, x, y + 0.06, z - d * 0.472, 0.102, 0.192, 0.092, -0.94);
      }
      const gape = 0.044 * (1 + sin(time * 3.5 + n * 2));
      rock(jade, headX, headY, headZ, 0.354, 0.282, 0.334);
      rock(dark, headX, headY - 0.06, headZ + 0.134, 0.244, 0.11 + gape, 0.245);
      rock(0x99df46, headX, headY - 0.113 - gape * 0.52, headZ + 0.126, 0.243, 0.067, 0.241, gape * 3);
      rock(0x32bd74, headX, headY + 0.013, headZ + 0.129, 0.268, 0.126, 0.258);
      for (const s of sides) {
        spike(crest, headX + s * 0.097, headY + 0.132, headZ - 0.06, 0.109, 0.274, 0.106, -0.76, -s * 0.37);
        rock(dark, headX + s * 0.108, headY + 0.068, headZ + 0.094, 0.124, 0.104, 0.115);
        rock(lime, headX + s * 0.114, headY + 0.092, headZ + 0.121, 0.082, 0.062, 0.079);
        spike(ivory, headX + s * 0.084, headY - 0.061, headZ + 0.204, 0.052, 0.125, 0.054, PI);
      }
      if (adult && n === 0) {
        drum(gold, headX, headY + 0.136, headZ, 0.187, 0.072, 0.19);
        for (let i = -1; i <= 1; i++)
          spike(gold, headX + 0.064 * i, headY + 0.212, headZ, 0.072, i ? 0.113 : 0.18, 0.075);
      }
    }
  }

  function serpent(phase: number, time: number) {
    const obsidian = 0x2c164e,
      purple = 0x7438b4,
      venom = 0xfe3b9b;
    // Alternate dorsal scutes and gold bands along a travelling S-curve.
    for (let i = 0; i < 17; i++) {
      const t = i / 16,
        r = 0.391 - 0.31 * t,
        x = (0.119 + t * 0.161) * sin(phase - 7 * t),
        z = 0.186 - 1.31 * t;
      rock(i % 5 === 3 ? gold : obsidian, x, r * 0.47 + 0.02, z, r, r, 0.26 - 0.137 * t);
      rock(i % 2 ? purple : venom, x, r * 0.887 + 0.021, z, r * 0.476, r * 0.238, 0.138 - 0.05 * t);
    }
    const x = 0.082 * sin(time * 2.1),
      y = 0.878 + 0.058 * cos(time * 2.6),
      z = 0.409;
    for (let i = 0; i < 6; i++) {
      const t = i / 6,
        cx = x * t,
        cy = 0.26 + t * (y - 0.26),
        cz = 0.2 + 0.21 * t - 0.151 * sin(PI * t);
      rock(obsidian, cx, cy, cz, 0.39 - t * 0.091, 0.316, 0.35);
      rock(i % 2 ? 0xff9c59 : gold, cx, cy - 0.028, cz + 0.135, 0.225, 0.119, 0.105);
    }
    // The cobra's flared hood has a paired eye pattern visible from above.
    for (const s of sides) {
      const hx = x + s * 0.275;
      rock(gold, hx, y - 0.135, z - 0.199, 0.487, 0.764, 0.175, 0.59, -s * 0.53);
      rock(purple, hx, y - 0.114, z - 0.203, 0.437, 0.682, 0.219, 0.59, -s * 0.53);
      for (let k = 0; k < 4; k++)
        spike(
          k === 2 ? gold : obsidian,
          x + s * (0.32 + k * 0.058),
          y - 0.302 + k * 0.132,
          z - 0.239,
          0.157,
          0.299,
          0.156,
          -0.53,
          -s * (1.94 - k * 0.36)
        );
      rock(dark, x + s * 0.347, y + 0.044, z - 0.109, 0.223, 0.228, 0.165, 0.59);
      rock(venom, x + s * 0.347, y + 0.077, z - 0.054, 0.139, 0.156, 0.11, 0.59);
      rock(ivory, x + s * 0.347, y + 0.111, z - 0.026, 0.054, 0.084, 0.065, 0.59);
    }
    rock(obsidian, x, y, z, 0.496, 0.342, 0.478);
    rock(0x9c48dd, x, y + 0.027, z + 0.138, 0.394, 0.207, 0.324);
    rock(dark, x, y - 0.111, z + 0.158, 0.32, 0.137, 0.272);
    rock(purple, x, y - 0.178, z + 0.139, 0.296, 0.082, 0.266);
    for (const s of sides) {
      spike(gold, x + s * 0.145, y + 0.174, z - 0.073, 0.159, 0.368, 0.146, -0.688, -s * 0.36);
      rock(venom, x + s * 0.155, y + 0.094, z + 0.132, 0.124, 0.102, 0.129);
      box(dark, x + s * 0.157, y + 0.115, z + 0.184, 0.029, 0.082, 0.041, 0.36);
      spike(ivory, x + s * 0.119, y - 0.139, z + 0.247, 0.075, 0.239, 0.073, PI - 0.13);
      spike(
        venom,
        x + s * 0.035,
        y - 0.122 + 0.021 * sin(time * 15),
        z + 0.35,
        0.033,
        0.213,
        0.026,
        1.53,
        -s * 0.31
      );
    }
    box(gold, x, y + 0.167, z + 0.022, 0.117, 0.118, 0.102, 0.49, PI / 4);
  }

  function beast(type: Enemy['type'], phase: number, time: number) {
    const lion = type === 'bossQuadrupedLion',
      stone = type === 'bossQuadrupedStoneBear';
    const hide = lion ? 0x519cf4 : stone ? 0x315b57 : 0x481931;
    const mantle = lion ? 0xb3f4ff : stone ? 0x7daba1 : 0x9c2133;
    const light = lion ? gold : stone ? 0x46ffb4 : 0xff471c;
    const breath = 0.023 * sin(time * 3),
      y = (lion ? 0.684 : 0.613) + breath + 0.024 * cos(2 * phase);
    rock(hide, 0, 0.441, -0.055, lion ? 0.507 : 0.786, 0.588 + breath, 1.068);
    rock(mantle, 0, y - 0.12, 0.201, lion ? 0.545 : 0.827, 0.624, 0.542);
    for (const s of sides) {
      for (const f of sides) {
        // Diagonal pairs plant, pivot over the wrist and lift for the return stroke.
        const step = sin(phase) * s * f,
          lift = Math.max(0, cos(phase) * s * f) * 0.093;
        const x = s * (lion ? 0.169 : 0.253),
          z = f * 0.292 + 0.125 * step,
          d = lion ? 0.17 : 0.266;
        rock(hide, x, 0.329 + lift * 0.4, z - 0.086 * step, d * 1.1, 0.391, d * 1.23, -step * 0.267);
        const limb = stone ? box : rock;
        limb(mantle, x, 0.189 + lift, z - 0.026 * step, d * 0.86, 0.243, d * 0.886, -step * 0.263);
        drum(light, x, 0.148 + lift, z, d * 0.937, 0.045, d * 0.937);
        limb(hide, x, 0.078 + lift, z + 0.05, d, 0.144, d * 1.18);
        for (let k = -1; k <= 1; k++)
          spike(
            stone ? light : ivory,
            x + k * d * 0.264,
            0.062 + lift,
            z + 0.05 + d * 0.599,
            0.056,
            0.109,
            0.052,
            1.74
          );
      }
    }
    if (lion) {
      // A swept double corona surrounds the crystal face.
      rock(0xdc6a19, 0, y, 0.344, 0.789, 0.78, 0.492);
      for (let i = 0; i < 16; i++) {
        const a = (i * PI) / 8,
          r = 0.354 + 0.023 * cos(3 * time + i);
        spike(
          i % 2 ? gold : 0xff8525,
          r * sin(a),
          y + r * cos(a),
          0.295,
          0.228,
          i % 2 ? 0.385 : 0.454,
          0.242,
          -0.24,
          -a
        );
        spike(i % 2 ? 0xffe870 : gold, 0.288 * sin(a), y + 0.288 * cos(a), 0.455, 0.157, 0.294, 0.169, 0.189, -a);
      }
      for (let i = 0; i < 10; i++) {
        const t = i / 9,
          x = 0.246 * sin(time * 2 - 2 * t) * t,
          z = -0.437 - 0.407 * sin(t * 2.24),
          ty = 0.396 + 0.413 * t * t;
        rock(i === 9 ? gold : hide, x, ty, z, i === 9 ? 0.192 : 0.092, i === 9 ? 0.224 : 0.149, 0.147);
        if (i === 9) spike(0xffed85, x, ty + 0.114, z, 0.108, 0.236, 0.117, 0.415);
      }
    } else if (stone) {
      // A broken stone arch rises above the shoulder blades.
      for (const s of sides) {
        box(0x384454, 0.31 * s, y + 0.03, 0.124, 0.317, 0.417, 0.413, -0.23, -s * 0.29);
        box(mantle, 0.343 * s, y + 0.099, 0.126, 0.298, 0.338, 0.409, -0.21, -s * 0.29);
        box(light, 0.37 * s, y + 0.26, 0.118, 0.158, 0.04, 0.158, -0.21, 0.785);
        for (let i = 0; i < 3; i++) {
          const h = 0.456 - i * 0.096;
          box(hide, s * 0.19, y + 0.113 - i * 0.069, -0.052 - i * 0.178, 0.202, h, 0.182, -0.293, -s * 0.21);
          box(light, s * 0.224, y + 0.218 - i * 0.106, -0.09 - i * 0.178, 0.216, 0.044, 0.198, -0.293, -s * 0.21);
        }
      }
      box(mantle, 0, y + 0.336, -0.092, 0.577, 0.12, 0.218, -0.243);
      box(light, 0, y + 0.477 + 0.029 * sin(4 * time), -0.097, 0.144, 0.144, 0.144, 0.6, 0.77);
    } else {
      for (const s of sides) {
        for (let i = 0; i < 4; i++) {
          const z = 0.238 - 0.183 * i;
          rock(0x28162a, s * 0.257, y + 0.009 - i * 0.044, z, 0.341, 0.326, 0.319);
          spike(0xc12828, s * 0.307, y + 0.178 - i * 0.053, z, 0.198, 0.444 - i * 0.048, 0.199, -0.6, -s * 0.499);
          spike(
            light,
            s * 0.35,
            y + 0.235 - i * 0.053,
            z - 0.026,
            0.095,
            0.34 - i * 0.036,
            0.111,
            -0.6,
            -s * 0.499
          );
        }
      }
      for (let i = 0; i < 5; i++) {
        const flame = 0.224 + 0.097 * sin(time * 9 + i);
        spike(i % 2 ? gold : light, 0, y + 0.191 - i * 0.04, 0.194 - i * 0.139, 0.194, flame, 0.222, -0.46);
      }
    }
    const z = lion ? 0.56 : 0.472;
    const skull = stone ? box : rock;
    skull(hide, 0, y, z, 0.516, 0.421, 0.416);
    skull(lion ? ivory : mantle, 0, y - 0.059, z + 0.215, 0.324, 0.211, 0.241);
    rock(dark, 0, y + 0.011, z + 0.32, 0.161, 0.095, 0.104);
    box(light, 0, y + 0.171, z + 0.137, 0.126, 0.125, 0.109, 0.527, 0.785);
    for (const s of sides) {
      rock(mantle, s * 0.201, y + 0.166, z - 0.058, 0.167, 0.178, 0.149);
      box(dark, s * 0.139, y + 0.073, z + 0.161, 0.163, 0.115, 0.108, 0.38, s * 0.26);
      box(
        lion ? 0xffdd43 : stone ? light : 0xff1632,
        s * 0.139,
        y + 0.083,
        z + 0.211,
        0.114,
        0.058,
        0.038,
        0.38,
        s * 0.26
      );
      spike(ivory, s * 0.107, y - 0.159, z + 0.26, 0.059, 0.152, 0.071, PI - 0.1);
      if (!lion && !stone) {
        // Split ram horns sweep out, then curl back toward the crown.
        drum(0x291630, s * 0.266, y + 0.238, z, 0.158, 0.354, 0.157, -0.33, -s * 0.78);
        drum(gold, s * 0.35, y + 0.323, z - 0.033, 0.161, 0.048, 0.16, -0.33, -s * 0.78);
        spike(ivory, s * 0.375, y + 0.43, z - 0.03, 0.141, 0.285, 0.145, 0.22, s * 0.19);
      }
    }
  }

  return (e: Enemy, phase: number, time: number) => {
    const clock = e.frozen ? 0 : time;
    switch (e.type) {
      case 'splitterBoss':
        hydra(phase, clock, e.isBoss);
        break;
      case 'bossSerpent':
        serpent(phase, clock);
        break;
      case 'bossQuadrupedBear':
      case 'bossQuadrupedStoneBear':
      case 'bossQuadrupedLion':
        beast(e.type, phase, clock);
        break;
      default:
        return false;
    }
    return true;
  };
}
