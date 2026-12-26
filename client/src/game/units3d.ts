import { makeBossModels } from './bossModels';
import { makeUnitAssets } from './unitAssets3d';
import * as THREE from 'three';
import type { GameEngineState } from './engine';
import type { Enemy, AlliedUnit } from './types';
import { CELL_SIZE } from './constants';

const ink = 0x221c32,
  leather = 0x64352a,
  bone = 0xffefc5,
  gold = 0xffba36;
const blue = 0x2374ef,
  steel = 0x95b4d2,
  white = 0xf3ffff,
  red = 0xdd3040;
const sides = [-1, 1];
const pigments: Record<Enemy['type'] | AlliedUnit['type'], number> = {
  goblin: 0x85cf39,
  imp: 0xfc4931,
  skeleton: bone,
  werewolf: 0x7b7199,
  orc: 0x56a842,
  golem: 0x877877,
  troll: 0x319887,
  banshee: 0x9c6aff,
  darkKnight: 0x433057,
  dragon: 0xd82a21,
  armored: 0x737c96,
  healer: 0xfff0cc,
  tunneler: 0xb36b40,
  flyer: 0x9b4ac4,
  splitterBoss: 0x97d72b,
  bossDragon: 0x9a1839,
  bossQuadrupedBear: 0x984629,
  bossQuadrupedHorse: 0x453047,
  bossQuadrupedLion: 0xffb333,
  bossQuadrupedWolf: 0x91aed6,
  bossQuadrupedStoneBear: 0x69798b,
  bossTitan: 0x55455a,
  bossSerpent: 0x1baa82,
  firebug: 0xff4825,
  leafbug: 0x9ed930,
  magmaCrab: 0xbb2918,
  scorpion: 0x622b8e,
  soldier: steel,
  hero: 0xf2ce62,
  wolf: 0xdde5ee,
  archer: 0x39b674,
  pikeman: steel,
  paladin: gold,
};

// Each silhouette is assembled in local space facing +Z. All units share four batches.
export function makeUnits(gallery = false, prepare?: (group: THREE.Group)=>void) {
  const group = new THREE.Group();
  const assets = makeUnitAssets(group,prepare);
  const material = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.82 });
  const shapes = [
    new THREE.BoxGeometry(),
    new THREE.DodecahedronGeometry(0.55),
    new THREE.ConeGeometry(0.5, 1, 6),
    new THREE.CylinderGeometry(0.5, 0.5, 1, 8),
  ];
  function batch(geometry: THREE.BufferGeometry, capacity = 256) {
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, new THREE.Color());
    mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    group.add(mesh);
    return mesh;
  }
  const batches = shapes.map(g => batch(g));
  const root = new THREE.Object3D(),
    part = new THREE.Object3D();
  const tint = new THREE.Color(),
    color = new THREE.Color();
  let blend = 0;
  function draw(
    kind: number,
    pigment: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    pitch = 0,
    roll = 0
  ) {
    let mesh = batches[kind];
    if (mesh.count === mesh.instanceMatrix.count) {
      const larger = batch(mesh.geometry, mesh.count * 2);
      larger.instanceMatrix.array.set(mesh.instanceMatrix.array);
      larger.instanceColor!.array.set(mesh.instanceColor!.array);
      larger.count = mesh.count;
      group.remove(mesh);
      mesh.dispose();
      mesh = batches[kind] = larger;
    }
    part.position.set(x, y, z);
    part.rotation.set(pitch, 0, roll);
    part.scale.set(w, h, d);
    part.updateMatrix();
    mesh.setMatrixAt(mesh.count, part.matrix.premultiply(root.matrix));
    mesh.setColorAt(mesh.count++, color.setHex(pigment).lerp(tint, blend));
  }
  const box = draw.bind(null, 0),
    rock = draw.bind(null, 1);
  const spike = draw.bind(null, 2),
    drum = draw.bind(null, 3);

  const drawBoss = makeBossModels(box, rock, spike, drum);

  function render(u: Enemy | AlliedUnit, time: number) {
    if (!u.alive) return;
    const e = 'isBoss' in u ? u : undefined;
    if (e?.reached) return;
    const t = u.type,
      skin = pigments[t],
      team = e ? red : blue;
    const phase = u.walkCycle * Math.PI * 2;
    const stride = Math.sin(phase);
    const wave = e?.frozen ? 0 : Math.sin(time * 9 + u.id.charCodeAt(0));
    const life = e?.dying ? e.dyingTimer / 300 : 1;
    const scale =
      life *
      (e
        ? e.isBoss
          ? 0.47 + e.size / 48
          : 0.61 + e.size / 52
        : t === 'hero' || t === 'golem'
          ? 1.04
          : 0.84);
    const angle = e ? e.moveAngle : (u.moveAngle * Math.PI) / 180;
    const lift = e?.isFlying ? 0.39 + wave * 0.055 : 0.025 * Math.abs(stride);
    const swing =
      'attackTimer' in u && u.targetId ? Math.max(0, 1 - (u.attackCooldown - u.attackTimer) / 180) : 0;
    root.position.set(u.x / CELL_SIZE, lift + 0.015, u.y / CELL_SIZE);
    root.rotation.set(0, Math.PI / 2 - angle, (1 - life) * 1.6 + stride * 0.042);
    root.scale.setScalar(scale);
    root.updateMatrix();
    blend = 0;
    if (e) {
      if (e.frozen) {
        tint.setHex(0x77eaff);
        blend = 0.64;
      } else if (e.poisonTimer > 0) {
        tint.setHex(0x76ff22);
        blend = 0.24;
      } else if (e.burnTimer > 0) {
        tint.setHex(0xff5500);
        blend = 0.34;
      } else if (e.slowTimer > 0) {
        tint.setHex(0x75cfff);
        blend = 0.25;
      }
      if (e.hitFlash > 0 && !e.dying) {
        tint.setHex(white);
        blend = e.hitFlash / (e.isBoss ? 680 : 150);
      }
      if (e.isTunneling) {
        for (let i = 0; i < 4; i++)
          rock(
            i % 2 ? leather : 0x996849,
            0.09 * Math.sin(i * 2),
            0.015,
            0.16 - i * 0.14,
            0.28,
            0.15 + 0.07 * Math.sin(phase + i),
            0.23
          );
        return;
      }
    }
    if (assets.draw(u, root, tint, blend)) return;
    if (e && drawBoss(e, phase, time)) return;
    const eyes = (y: number, z: number, pupil = gold) => {
      for (const s of sides) {
        box(ink, 0.091 * s, y, z, 0.148, 0.096, 0.065, 0, s * 0.19);
        box(pupil, 0.091 * s, y, z + 0.035, 0.069, 0.051, 0.024, 0, s * 0.19);
      }
    };

    if (t === 'firebug' || t === 'leafbug' || t === 'scorpion' || t === 'magmaCrab') {
      const claws = t === 'scorpion' || t === 'magmaCrab';
      rock(ink, 0, 0.22, 0, 0.57, 0.38, 0.66);
      rock(skin, 0, 0.31, -0.065, 0.56, 0.39, 0.58);
      box(claws ? gold : ink, 0, 0.485, -0.055, 0.045, 0.035, 0.29);
      eyes(0.275, 0.297);
      for (const s of sides) {
        for (let i = -1; i <= 1; i++)
          box(
            ink,
            0.3 * s,
            0.115,
            i * 0.164 + 0.046 * s * stride * (i ? 1 : -1),
            0.21,
            0.082,
            0.072,
            0,
            -s * 0.93
          );
        if (claws) {
          rock(skin, s * 0.32, 0.28 + s * stride * 0.05, 0.32, 0.25, 0.25, 0.31);
          spike(gold, s * 0.31, 0.32, 0.5, 0.11, 0.22, 0.11, 1.25, s * 0.46);
        } else {
          spike(ink, s * 0.144, 0.375, 0.32, 0.055, 0.23, 0.055, 0.58, -s * 0.52);
          rock(t === 'firebug' ? gold : 0x418531, s * 0.158, 0.45, -0.08, 0.092, 0.055, 0.15);
        }
      }
      if (t === 'scorpion') {
        for (let i = 0; i < 4; i++) rock(skin, 0, 0.3 + i * 0.13, -0.3 - 0.16 * Math.sin(i), 0.17, 0.21, 0.2);
        spike(red, 0, 0.68, -0.13, 0.155, 0.28, 0.155, 1.94);
      }
      return;
    }
    const dragon = t === 'dragon' || t === 'bossDragon' || t === 'flyer';
    if (dragon || t.startsWith('bossQuadruped') || t === 'wolf' || t === 'werewolf') {
      const horse = t === 'bossQuadrupedHorse';
      const head = horse ? 0.83 : 0.57;
      rock(skin, 0, 0.389, 0, 0.55, 0.56, 0.91);
      rock(
        !e ? blue : skin,
        0,
        head - 0.1,
        0.27,
        0.5,
        horse ? 0.73 : 0.6,
        0.48,
        0.27
      );
      rock(skin, 0, head, 0.469, 0.5, 0.45, 0.47);
      rock(horse ? ink : bone, 0, head - 0.09, 0.677, 0.27, 0.19, 0.25);
      box(ink, 0, head - 0.04, 0.785, 0.145, 0.096, 0.09);
      eyes(head + 0.028, 0.66, e ? gold : blue);
      for (const s of sides) {
        for (const f of sides) {
          const step = s * f * stride;
          rock(
            skin,
            s * 0.19,
            0.183 + 0.043 * step,
            f * 0.259 + 0.093 * step,
            0.19,
            0.355,
            0.19,
            step * 0.35
          );
          rock(ink, s * 0.19, 0.068 + 0.045 * step, f * 0.259 + 0.13 * step, 0.17, 0.131, 0.21);
        }
        spike(dragon ? gold : skin, s * 0.156, head + 0.227, 0.4, 0.155, 0.265, 0.15, -0.43, -s * 0.32);
        if (dragon) {
          const flap = 0.4 + wave * 0.64;
          rock(
            t === 'flyer' ? 0x59308c : 0xf35a2a,
            s * (0.23 + 0.31 * Math.cos(flap)),
            0.54 + 0.31 * Math.sin(flap),
            -0.09,
            0.82,
            0.1,
            0.61,
            0,
            s * flap
          );
          box(
            skin,
            s * (0.21 + 0.34 * Math.cos(flap)),
            0.57 + 0.34 * Math.sin(flap),
            0.13,
            0.8,
            0.084,
            0.091,
            0,
            s * flap
          );
        }
      }
      spike(horse ? red : skin, 0.08 * stride, 0.424, -0.568, 0.24, 0.57, 0.24, -1.32, stride * 0.24);
      if (horse || dragon)
        for (let i = 0; i < 4; i++)
          spike(
            horse ? red : gold,
            0,
            horse ? 0.95 - i * 0.089 : 0.68,
            0.27 - i * 0.17,
            0.145,
            0.28,
            0.17,
            -0.51
          );
      return;
    }

    const bulky = t === 'golem' || t === 'bossTitan' || t === 'troll' || t === 'orc';
    const knight =
      t === 'darkKnight' ||
      t === 'armored' ||
      t === 'pikeman' ||
      t === 'hero' ||
      t === 'paladin' ||
      t === 'soldier';
    const cloak = t === 'healer' || t === 'banshee' || t === 'archer';
    const skull = t === 'skeleton';
    const rocky = t === 'golem' || t === 'bossTitan';
    const width = bulky ? 0.52 : 0.393;
    const face = bulky ? 0.674 : 0.6;
    if (cloak) spike(skin, 0, 0.34, 0, 0.565, 0.69, 0.508);
    else {
      rock(knight || bulky || skull ? skin : leather, 0, 0.348, 0, width, 0.405, 0.325);
      drum(skull ? leather : ink, 0, 0.279, 0, width * 0.93, 0.082, 0.32);
      box(gold, 0, 0.279, 0.161, 0.093, 0.074, 0.028);
    }
    if (!e || knight || t === 'goblin') {
      box(team, 0, 0.432, -0.132, width, 0.083, 0.208);
      box(team, 0, 0.325, -0.218, width, 0.337, 0.055, 0.382 + wave * 0.085);
    }
    if (rocky) rock(e ? 0xff731b : 0x4eeaff, 0, 0.386, 0.166, 0.16, 0.21, 0.093);
    for (const s of sides) {
      const step = stride * s;
      if (t !== 'banshee') {
        box(skull ? bone : ink, s * 0.104, 0.136, step * 0.054, 0.113, 0.21, 0.115, -step * 0.53);
        rock(
          rocky ? skin : leather,
          s * 0.104,
          0.072 + 0.054 * Math.max(0, step),
          0.043 + step * 0.099,
          0.17,
          0.138,
          0.217
        );
      }
      const hand = -0.088 * step + (s > 0 ? 0.23 * swing : 0);
      rock(knight ? ink : skin, s * width * 0.57, 0.341, hand, 0.15, 0.273, 0.163, step * 0.58);
      rock(bulky ? skin : leather, s * width * 0.6, 0.268, hand + 0.05, bulky ? 0.24 : 0.147, 0.17, 0.173);
      if (knight || bulky)
        rock(rocky ? skin : knight ? gold : leather, s * width * 0.551, 0.456, 0, 0.234, 0.196, 0.274);
      if (s < 0 && (knight || skull)) {
        drum(team, -0.282, 0.339, 0.152, 0.316, 0.087, 0.316, Math.PI / 2);
        box(gold, -0.282, 0.339, 0.202, 0.099, 0.099, 0.043, 0, 0.785);
      }
    }
    if (knight || t === 'healer' || t === 'archer') {
      const staff = t === 'healer' || t === 'pikeman';
      box(
        staff || t === 'archer' ? leather : white,
        0.295,
        0.448,
        0.212 + swing * 0.22,
        0.061,
        staff ? 0.785 : 0.463,
        0.063,
        0.32 + swing
      );
      if (staff) {
        if (t === 'healer') {
          box(red, 0.295, 0.834, 0.349, 0.081, 0.242, 0.08);
          box(red, 0.295, 0.834, 0.349, 0.224, 0.081, 0.08);
        } else spike(white, 0.295, 0.887, 0.36, 0.131, 0.231, 0.128, 0.32);
      } else if (knight) box(gold, 0.295, 0.328, 0.167 + swing * 0.22, 0.206, 0.054, 0.071);
      else
        for (const s of sides) box(leather, 0.295, 0.443 + s * 0.182, 0.217, 0.052, 0.226, 0.06, -s * 0.78);
    }
    rock(skin, 0, face, 0, 0.446, 0.398, 0.412);
    if (knight || t === 'tunneler') {
      drum(skin, 0, face + 0.045, 0, 0.464, 0.206, 0.464);
      drum(t === 'tunneler' ? gold : ink, 0, face + 0.025, 0, 0.476, 0.049, 0.476);
      box(team, 0, face + 0.183, -0.035, 0.092, 0.159, 0.344, -0.18);
    }
    if (cloak) {
      spike(skin, 0, face + 0.166, -0.051, 0.466, 0.335, 0.445, -0.477);
      rock(ink, 0, face, 0.121, 0.347, 0.307, 0.196);
    }
    eyes(face - 0.024, 0.201, e ? gold : 0x54dfff);
    if (skull) box(bone, 0, face - 0.142, 0.142, 0.217, 0.106, 0.112);
    for (const s of sides) {
      if (t === 'goblin' || t === 'orc' || t === 'troll')
        spike(skin, s * 0.241, face + 0.048, 0, 0.153, 0.277, 0.135, -0.21, -s * 1.119);
      if (t === 'imp' || t === 'darkKnight' || t === 'bossTitan')
        spike(bone, s * 0.171, face + 0.191, 0, 0.127, 0.283, 0.136, -0.33, -s * 0.51);
      if (t === 'orc' || t === 'troll') spike(bone, s * 0.116, face - 0.117, 0.177, 0.074, 0.153, 0.074);
      if (t === 'imp')
        rock(
          0x672452,
          s * 0.274,
          0.425 + wave * 0.075,
          -0.185,
          0.389,
          0.131,
          0.271,
          0,
          s * (0.45 + 0.57 * wave)
        );
    }
  }

  function update(s: GameEngineState, time: number) {
    for (const wave of s.nextWavePreview)assets.warmup(wave.type);
    assets.begin(time, gallery ? [] : s.waypoints, s.alliedUnits, s.enemies);
    for (const mesh of batches) mesh.count = 0;
    for (const enemy of s.enemies) render(enemy, time);
    for (const ally of s.alliedUnits) render(ally, time);
    if(!gallery && s.waypoints.length)assets.court(s.waypoints[s.waypoints.length-1][1]+.5);
    assets.end();
    for (const mesh of batches) {
      mesh.visible = mesh.count > 0;
      for (const attribute of [mesh.instanceMatrix, mesh.instanceColor!]) {
        attribute.clearUpdateRanges();
        if (mesh.count) {
          attribute.addUpdateRange(0, mesh.count * attribute.itemSize);
          attribute.needsUpdate = true;
        }
      }
    }
  }
  function dispose() {
    assets.dispose();
    group.clear();
    for (const mesh of batches) mesh.dispose();
    for (const geometry of shapes) geometry.dispose();
    material.dispose();
  }
  return { group, update, dispose };
}
