import * as T from 'three';
import type { Enemy } from './types';

// Layer transformations over the walk clip, restoring its pose before the
// mixer advances. Three can skip writes for unchanged animation channels.
export function dragonEffects(model: T.Object3D, airborne = false) {
  const bones = ['Neck','Skull','Jaw','Wing.L','Wing.R','Chest','Tail.0'].map(name =>
    model.getObjectByName(T.PropertyBinding.sanitizeNodeName(name))!
  );
  const [neck, skull, jaw, left, right, chest, tail] = bones;
  const rest = bones.map(b => b.quaternion.clone());
  const origin = chest.position.clone();
  const particles = new T.BufferGeometry();
  const xyz = new T.BufferAttribute(new Float32Array(54 * 3), 3);
  const colors = new T.BufferAttribute(new Float32Array(54 * 3), 3);
  particles.setAttribute('position', xyz);
  particles.setAttribute('color', colors);
  const material = new T.PointsMaterial({
    size: 3, sizeAttenuation: false, transparent: true, vertexColors: true, blending: T.AdditiveBlending, depthWrite: false,
  });
  const sparks = new T.Points(particles, material);
  sparks.onBeforeRender = (_renderer, _scene, camera) => {
    material.size = camera instanceof T.OrthographicCamera && camera.right - camera.left < 9 ? 4 : 1.65;
  };
  sparks.frustumCulled = false;
  model.add(sparks);
  const mouth = new T.Vector3();
  const heat: T.MeshStandardMaterial[] = [];
  model.traverse(o => {
    if (o instanceof T.Mesh && o.material.name === 'Sunfire') heat.push(o.material);
  });
  function restore() {
    bones.forEach((b,i) => b.quaternion.copy(rest[i]));
    chest.position.copy(origin);
  }
  function update(e: Enemy) {
    bones.forEach((b,i) => rest[i].copy(b.quaternion));
    origin.copy(chest.position);
    const t = (e.bossTime ?? 0) / 1000;
    const death = e.dying ? 1 - Math.max(0,e.dyingTimer / 300) : 0;
    const rage = e.hp <= e.maxHp * (airborne ? .35 : .5) && !e.dying ? 1 : 0;
    const phase = t % 4.8;
    const breath = e.dying ? 0 : Math.sin(Math.PI * Math.min(1,phase / 1.25)) ** 2;
    const flare = rage * (.72 + .28 * Math.sin(t * 9));
    neck.rotateX(-.34 * breath - .12 * flare + .84 * death);
    skull.rotateX(.39 * breath + .07 * flare + .3 * death);
    jaw.rotateX(.47 * breath + .13 * flare);
    const spread = .26 * breath + .18 * flare - .64 * death;
    left.rotateZ(spread);
    right.rotateZ(-spread);
    tail.rotateY(.22 * flare * Math.sin(t * 7));
    chest.position.y -= death * .33;
    for (const m of heat) m.emissiveIntensity = (2.2 + flare * 4 + breath * 3) * (1-death);
    skull.localToWorld(mouth.set(0,-.345,.015));
    model.worldToLocal(mouth);
    sparks.visible = !e.frozen;
    for (let i=0;i<54;i++) {
      const f = (i*.618 + t * (i<26 ? .81 : 2.5)) % 1;
      const a = i*2.4 + f*2;
      const fire = i>=26;
      const r = fire ? (.018+.13*f)*breath : .32+f*.21;
      const intensity = (fire ? breath*2 : .55+flare+death) * Math.sin(f*Math.PI);
      if (airborne) colors.setXYZ(i,.53*intensity,.32*intensity,intensity);
      else colors.setXYZ(i,intensity,intensity*(.19+.52*(1-f)),.025*intensity);
      xyz.setXYZ(i, (fire ? mouth.x : 0)+Math.cos(a)*r,
        fire ? mouth.y+Math.sin(a)*r : .43+f*(1.1+flare*.4),
        fire ? mouth.z+f*breath*.93 : Math.sin(a)*r);
    }
    xyz.needsUpdate = colors.needsUpdate = true;
  }
  return {restore,update,dispose(){ particles.dispose(); material.dispose(); }};
}

