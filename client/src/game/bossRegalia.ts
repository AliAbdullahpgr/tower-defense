import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Point = [number, number, number];
const gold = 0xffb135,
  ivory = 0xffedbf,
  iron = 0x293048,
  basalt = 0x322839,
  bronze = 0xbc5630,
  ruby = 0xb82b36,
  silver = 0xabc4dc,
  jade = 0x1a8181,
  midnight = 0x162335;
const sides = [-1, 1];
const up = new T.Vector3(0, 1, 0);

// Dimensions below are measured in the original GLBs in frame zero of Walk or Flying.
// Convert each complete plate to its bone's coordinates once, before the first live pose.
export function bossRegalia(
  model: T.Object3D,
  type: string,
  walk: T.AnimationAction,
  mixer: T.AnimationMixer
) {
  const sun = type === 'dragon',
    crimson = type === 'bossDragon',
    titan = type === 'bossTitan',
    horse = type === 'bossQuadrupedHorse',
    wolf = type === 'bossQuadrupedWolf';
  if (!sun && !crimson && !titan && !horse && !wolf) return;
  walk.play();
  mixer.update(0);
  model.updateWorldMatrix(true, true);
  const light = horse ? 0x57ffdc : wolf ? 0x72e7ff : sun ? 0x57eeff : crimson ? 0xff861c : 0xff6816;
  const metal = new T.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.55,
    metalness: 0.19,
    side: T.DoubleSide,
  });
  const energy = new T.MeshStandardMaterial({
    color: light,
    emissive: light,
    emissiveIntensity: 0.8,
    flatShading: true,
  });
  const batches = new Map<string, T.BufferGeometry[]>();
  const meshes: T.Mesh[] = [];
  let bone = 'Head';
  function add(color: number, shape: T.BufferGeometry) {
    const geo = shape.index ? shape.toNonIndexed() : shape;
    if (geo !== shape) shape.dispose();
    geo.deleteAttribute('uv');
    const rgb = new T.Color(color),
      colors = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    geo.setAttribute('color', new T.BufferAttribute(colors, 3));
    const key = bone + (color === light ? '*' : '');
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key)!.push(geo);
  }
  function plate(color: number, p: Point, size: Point, tilt = 0, roll = 0) {
    add(
      color,
      new T.DodecahedronGeometry(1)
        .scale(...size)
        .rotateX(tilt)
        .rotateZ(roll)
        .translate(...p)
    );
  }
  function facet(color: number, p: Point, size: Point, tilt = 0, roll = 0) {
    add(
      color,
      new T.OctahedronGeometry(1)
        .scale(...size)
        .rotateX(tilt)
        .rotateZ(roll)
        .translate(...p)
    );
  }
  function shaft(color: number, a: Point, b: Point, base: number, tip = base) {
    const from = new T.Vector3(...a),
      end = new T.Vector3(...b),
      dir = end.clone().sub(from);
    const shape = new T.CylinderGeometry(tip, base, dir.length(), 7);
    shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, dir.normalize()));
    const mid = from.lerp(end, 0.5);
    add(color, shape.translate(mid.x, mid.y, mid.z));
  }
  function horn(color: number, a: Point, b: Point, c: Point, r: number) {
    shaft(color, a, b, r, r * 0.6);
    shaft(color, b, c, r * 0.64, 0);
  }
  if (sun || crimson) {
    bone = 'Head3';
    if (sun) {
      // A scalloped sun disk sits behind the skull, with the outer blades following the wings.
      add(0xa799ff, new T.TorusGeometry(0.83, 0.055, 6, 24).rotateX(-0.63).translate(0, 1.26, -0.36));
      for (let i = -4; i <= 4; i++) {
        const angle = i * 0.36,
          x = Math.sin(angle),
          y = Math.cos(angle);
        shaft(
          i % 2 ? 0xacfaff : 0xa799ff,
          [x * 0.78, 1.26 + y * 0.625, -0.36 - y * 0.46],
          [x * 1.08, 1.26 + y * 0.87, -0.36 - y * 0.64],
          0.115,
          0
        );
      }
      plate(0x562595, [0, 1.315, 0.068], [0.708, 0.26, 0.589]);
      plate(0xa799ff, [0, 1.364, 0.213], [0.63, 0.224, 0.538]);
      facet(0x562595, [0, 1.54, 0.424], [0.246, 0.136, 0.32], 0.51);
      facet(light, [0, 1.631, 0.48], [0.118, 0.096, 0.21], 0.51);
    } else {
      plate(basalt, [0, 1.34, 0.065], [0.74, 0.28, 0.61]);
      facet(ruby, [0, 1.555, 0.086], [0.346, 0.155, 0.61]);
      facet(light, [0, 1.684, 0.116], [0.088, 0.071, 0.314]);
      for (const s of sides) {
        horn(iron, [s * 0.395, 1.338, 0.09], [s * 0.843, 1.61, -0.217], [s * 0.77, 2.061, -0.795], 0.198);
        shaft(gold, [s * 0.54, 1.42, -0.012], [s * 0.622, 1.478, -0.064], 0.194, 0.175);
        horn(0xacfaff, [s * 0.39, 0.461, 0.515], [s * 0.452, 0.34, 0.688], [s * 0.37, 0.258, 0.864], 0.081);
        shaft(gold, [0, 1.245, 0.658], [s * 0.581, 1.33, 0.41], 0.048, 0.077);
      }
    }
    for (const s of sides) {
      bone = 'Wing4' + (s > 0 ? 'L' : 'R');
      if (sun) {
        for (let i = 0; i < 4; i++) {
          const start: Point = [s * (0.866 + i * 0.174), 0.876 + i * 0.117, -0.054];
          const end: Point = [s * (1.11 + i * 0.248), 0.653 + i * 0.239, -0.86 + i * 0.143];
          shaft(i % 2 ? 0xacfaff : 0x562595, start, end, 0.16, 0);
        }
        shaft(0xa799ff, [s * 0.88, 0.914, 0.021], [s * 1.58, 1.386, 0.035], 0.081, 0.028);
        facet(light, [s * 1.517, 1.354, 0], [0.081, 0.122, 0.1]);
      } else {
        horn(basalt, [s * 0.83, 0.865, -0.022], [s * 1.484, 1.282, 0.01], [s * 1.84, 1.41, -0.27], 0.105);
        for (let i = 0; i < 3; i++) {
          const x = 0.904 + i * 0.226,
            y = 0.898 + i * 0.144;
          shaft(ruby, [s * x, y, 0], [s * (x + 0.252), y - 0.111, -0.649], 0.152, 0);
          shaft(iron, [s * x, y + 0.048, 0], [s * (x + 0.267), y - 0.078, -0.712], 0.058, 0);
        }
      }
    }
  } else if (titan) {
    plate(basalt, [0, 3.646, 0.767], [0.829, 0.38, 0.632]);
    facet(bronze, [0, 3.889, 0.88], [0.487, 0.232, 0.682]);
    facet(light, [0, 4.062, 0.944], [0.156, 0.138, 0.426]);
    for (const s of sides) {
      bone = 'Head';
      horn(ivory, [s * 0.458, 3.566, 0.735], [s * 1.214, 3.869, 0.684], [s * 1.433, 4.503, 0.33], 0.248);
      shaft(bronze, [s * 0.541, 3.622, 0.731], [s * 0.766, 3.704, 0.724], 0.265, 0.236);
      shaft(light, [s * 0.119, 3.46, 1.38], [s * 0.527, 3.553, 1.269], 0.074, 0.044);
      bone = s > 0 ? 'ArmL' : 'ArmR';
      for (let i = 0; i < 3; i++) {
        const y = 3.391 - i * 0.203;
        plate(i === 1 ? bronze : basalt, [s * 1.086, y, -0.073], [0.746 - i * 0.041, 0.345, 0.831]);
        shaft(light, [s * 0.945, y + 0.031, 0.661], [s * 1.461, y + 0.096, 0.409], 0.045);
      }
      for (let i = 0; i < 3; i++) {
        const x = 0.779 + i * 0.311;
        shaft(iron, [s * x, 3.551, 0.024], [s * (x + 0.21), 4.233 - i * 0.095, -0.384], 0.216, 0);
        shaft(light, [s * x, 3.592, 0.067], [s * (x + 0.135), 3.97 - i * 0.06, -0.144], 0.069, 0);
      }
    }
    bone = 'Body';
    for (let i = 0; i < 3; i++) {
      const z = -0.699 + i * 0.373;
      facet(iron, [0, 3.389, z], [0.81, 0.329, 0.284]);
      facet(light, [0, 3.658, z], [0.399, 0.128, 0.151]);
    }
  } else if (horse) {
    // Spectral chamfron, branching antlers and a rib cage over dark barding.
    plate(ivory, [0, 4.037, 2.989], [0.417, 0.423, 0.758], 0.61);
    facet(midnight, [0, 4.31, 2.953], [0.249, 0.154, 0.565], 0.61);
    facet(light, [0, 4.423, 2.99], [0.107, 0.079, 0.296], 0.61);
    for (const s of sides) {
      bone = 'Head';
      horn(ivory, [s * 0.181, 4.263, 2.499], [s * 0.562, 4.896, 2.042], [s * 0.695, 5.246, 1.173], 0.135);
      shaft(ivory, [s * 0.544, 4.837, 2.092], [s * 0.893, 5.32, 2.29], 0.102, 0);
      shaft(light, [s * 0.613, 5.001, 1.755], [s * 0.964, 5.426, 1.65], 0.085, 0);
      facet(light, [s * 0.347, 4.16, 2.915], [0.091, 0.108, 0.227], 0.41);
      bone = 'Torso2';
      plate(midnight, [s * 0.481, 2.737, -0.028], [0.406, 0.817, 1.531]);
      for (let i = 0; i < 5; i++) {
        const z = -1.072 + i * 0.516;
        horn(ivory, [0, 3.39, z], [s * 0.844, 3.07, z], [s * 0.913, 2.085, z - 0.344], 0.111);
        facet(light, [s * 0.849, 3.083, z], [0.101, 0.113, 0.102]);
      }
    }
    bone = 'Neck2';
    for (let i = 0; i < 6; i++) {
      const y = 3.34 + i * 0.217,
        z = 0.929 + i * 0.207;
      shaft(i % 2 ? jade : light, [0, y, z], [0, y + 0.66, z - 0.664], 0.239, 0);
    }
  } else {
    // Lamellar blue steel, crimson saddle cloth and a swept segmented tail guard.
    plate(iron, [0, 2.201, 2.112], [0.458, 0.241, 0.535], 0.25);
    facet(silver, [0, 2.366, 2.183], [0.363, 0.147, 0.488], 0.25);
    facet(light, [0, 2.482, 2.176], [0.112, 0.082, 0.328], 0.25);
    for (const s of sides) {
      bone = 'Head';
      shaft(ivory, [s * 0.218, 1.887, 2.419], [s * 0.187, 1.618, 2.516], 0.072, 0);
      bone = 'Torso3';
      plate(ruby, [s * 0.412, 1.82, 0.776], [0.322, 0.566, 1.036]);
      for (let i = 0; i < 3; i++) {
        const z = 1.315 - i * 0.394;
        plate(i === 1 ? silver : iron, [s * 0.428, 1.932, z], [0.413, 0.425, 0.377], -0.23, s * -0.44);
        shaft(gold, [s * 0.45, 2.291, z], [s * 0.747, 1.968, z], 0.049);
        shaft(ivory, [s * 0.537, 2.187, z], [s * 0.865, 2.572, z - 0.276], 0.111, 0);
      }
    }
    bone = 'Torso';
    for (let i = 0; i < 4; i++) {
      const z = 0.395 - i * 0.348;
      facet(i % 2 ? iron : silver, [0, 2.064, z], [0.614, 0.238, 0.417], -0.236);
      facet(light, [0, 2.258, z], [0.114, 0.091, 0.176], -0.236);
    }
    bone = 'Tail4';
    for (let i = 0; i < 3; i++)
      shaft(
        iron,
        [0, 1.394 - i * 0.133, -1.45 - i * 0.17],
        [0, 1.64 - i * 0.133, -1.771 - i * 0.17],
        0.122,
        0
      );
  }
  for (const [key, parts] of batches) {
    const lit = key.endsWith('*'),
      socket = model.getObjectByName(lit ? key.slice(0, -1) : key);
    if (socket) {
      const geo = mergeGeometries(parts);
      geo.applyMatrix4(socket.matrixWorld.clone().invert().multiply(model.matrixWorld));
      const mesh = new T.Mesh(geo, lit ? energy : metal);
      mesh.name = 'Regalia_' + key;
      mesh.castShadow = !lit;
      socket.add(mesh);
      meshes.push(mesh);
    }
    for (const g of parts) g.dispose();
  }
  walk.stop();
  // One animated burst of sparks per rig. The particles stay within its footprint.
  const sparks = new T.InstancedMesh(new T.OctahedronGeometry(1), energy, 8);
  sparks.frustumCulled = false;
  sparks.instanceMatrix.setUsage(T.DynamicDrawUsage);
  model.add(sparks);
  const tmp = new T.Object3D();
  const height = titan ? 4 : horse ? 4.2 : wolf ? 2.44 : 1.68;
  let elapsed = 0;
  function update(dt: number, tint: T.Color, blend: number) {
    elapsed += dt;
    metal.color.setHex(0xffffff).lerp(tint, blend);
    metal.emissive.copy(tint).multiplyScalar(blend * 0.52);
    energy.emissiveIntensity = 0.65 + 0.38 * Math.sin(elapsed * 4);
    energy.emissive.setHex(light).lerp(tint, blend);
    for (let i = 0; i < sparks.count; i++) {
      const t = (elapsed * 0.79 + i * 0.381) % 1,
        angle = i * 2.4 + t * 1.64;
      const radius = height * (wolf || horse ? 0.218 : 0.389);
      tmp.position.set(
        Math.cos(angle) * radius,
        height * (0.49 + t * 0.659),
        Math.sin(angle) * radius - t * height * 0.322
      );
      const size = Math.sin(t * Math.PI) * height * 0.023;
      tmp.scale.set(size, size * 1.81, size);
      tmp.rotation.set(-0.34, angle, 0.18);
      tmp.updateMatrix();
      sparks.setMatrixAt(i, tmp.matrix);
    }
    sparks.instanceMatrix.needsUpdate = true;
  }
  function dispose() {
    for (const mesh of [...meshes, sparks]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    sparks.dispose();
    metal.dispose();
    energy.dispose();
  }
  return { update, dispose };
}
