import { serpentMotion } from './serpentMotion';
import { bossEffects } from './bossEffects';
import { dragonEffects } from './dragonEffects';
import { bossRegalia } from './bossRegalia';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { AlliedUnit, Enemy } from './types';

// Scale converts the source rig's animated height to cell units before role sizing.
// See docs/units.md for provenance and the model selection rationale.
type Rig = [name: string, scale: number, color?: number];
const enemies: Partial<Record<Enemy['type'], Rig>> = {
  goblin: ['CubGoblin', 0.291],
  imp: ['CutDemon', 0.41],
  skeleton: ['Skeleton_Minion', 0.42],
  werewolf: ['UltWolf', 0.206, 0xc3baff],
  orc: ['CubGiant', 0.238, 0x9bff8c],
  golem: ['CutCyclops', 0.476, 0xc1ada9],
  troll: ['CutYeti', 0.474, 0x83ffce],
  banshee: ['CutGhost', 0.476, 0xca9aff],
  darkKnight: ['Skeleton_Warrior', 0.382, 0xd69cff],
  armored: ['Knight', 0.396, 0xff9479],
  healer: ['Mage', 0.37],
  tunneler: ['Skeleton_Rogue', 0.368, 0xffae68],
  flyer: ['CutBat', 0.336],
  magmaCrab: ['CutCrab', 0.339],
  dragon: ['bosses/Vesper', .74],
  bossDragon: ['bosses/Cinderwing', 0.79],
  splitterBoss: ['bosses/Viridia', 0.62],
  bossQuadrupedHorse: ['bosses/PaleRider', .89],
  bossQuadrupedWolf: ['bosses/Skoll', .9],
  bossQuadrupedLion: ['bosses/Aurelion', .89],
  bossQuadrupedBear: ['bosses/Ravok', .88],
  bossQuadrupedStoneBear: ['bosses/TorGranite', .87],
  bossSerpent: ['bosses/Nyxara', .82],
  bossTitan: ['bosses/Calderon', 0.53],
};
const allies: Partial<Record<AlliedUnit['type'], Rig>> = {
  pikeman: ['Knight', 0.305, 0xa2cbff],
  soldier: ['Knight', 0.29],
  hero: ['Barbarian', 0.37],
  wolf: ['UltWolf', 0.212, 0x92dfff],
  skeleton: ['Skeleton_Rogue', 0.4, 0x76dfff],
  archer: ['Rogue_Hooded', 0.31],
  paladin: ['Knight', 0.348, 0xffdd89],
  golem: ['CutCyclops', 0.467, 0x78ccff],
};

function freeAsset(gltf: GLTF) {
  const textures = new Set<THREE.Texture>();
  gltf.scene.traverse(node => {
    if (node instanceof THREE.SkinnedMesh) node.skeleton.dispose();
    if (!(node instanceof THREE.Mesh)) return;
    node.geometry.dispose();
    for (const material of [node.material].flat()) {
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
      material.dispose();
    }
  });
  for (const texture of textures) {
    texture.image?.close?.();
    texture.dispose();
  }
}

function createActor(asset: GLTF, rig: Rig, type: string) {
  const model = clone(asset.scene);
  let cadence = 0;
  const ranged = type === 'archer';
  const heavy = type === 'hero' || type === 'paladin' || type === 'golem';
  const windup = ranged ? 240 : heavy ? 310 : 215;
  const recovery = ranged ? 245 : heavy ? 355 : 270;
  const group = new THREE.Group();
  group.add(model);
  model.scale.setScalar(rig[1]);
  const mixer = new THREE.AnimationMixer(model);
  const materials = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
  const skeletons = new Set<THREE.Skeleton>();
  const flash = new THREE.Color();
  const baseColor = new THREE.Color(rig[2] ?? 0xffffff);
  // Use the source hand socket and retain the knight's animated grip.
  const pike: THREE.Mesh[] = [];
  if (type === 'pikeman') {
    const socket = model.getObjectByName('1H_Sword');
    if (socket) {
      const grip = new THREE.Group();
      grip.position.copy(socket.position);
      grip.quaternion.copy(socket.quaternion);
      grip.scale.copy(socket.scale);
      socket.parent!.add(grip);
      socket.visible = false;
      pike.push(
        new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.04, 2.45, 7),
          new THREE.MeshStandardMaterial({ color: 0x734020 })
        ),
        new THREE.Mesh(
          new THREE.OctahedronGeometry(0.16),
          new THREE.MeshStandardMaterial({ color: 0xd4eeff })
        ),
        new THREE.Mesh(
          new THREE.CylinderGeometry(0.075, 0.075, 0.14, 7),
          new THREE.MeshStandardMaterial({ color: 0xffbb42 })
        )
      );
      pike[0].position.y = 0.78;
      pike[1].position.y = 2.22;
      pike[1].scale.y = 2.35;
      pike[2].position.y = 1.94;
      grip.add(...pike);
    }
  }
  model.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    if (node instanceof THREE.SkinnedMesh) skeletons.add(node.skeleton);
    node.castShadow = true;
    if (pike.includes(node)) return;
    node.frustumCulled = false;
    const source = node.material as THREE.MeshStandardMaterial;
    if((type==='soldier'||type==='pikeman'||type==='paladin')&&node.name==='Knight_Cape'){
      const cloth=new THREE.MeshStandardMaterial({color:type==='paladin'?0xf8db8c:type==='pikeman'?0x237b86:0x224b94,side:THREE.DoubleSide});
      cloth.userData.owned=true;
      materials.set(cloth,cloth.clone());
      node.material=materials.get(cloth)!;
      return;
    }
    if (!materials.has(source)) materials.set(source, source.clone());
    node.material = materials.get(source)!;
  });
  const action = (...names: string[]) => {
    const clip = asset.animations.find(a => names.includes(a.name));
    return clip ? mixer.clipAction(clip) : null;
  };
  // Authored Blender tracks may be split by object. Keep all limbs on the same clock.
  const authored = rig[0].startsWith('bosses/');
  const walk = authored
    ? mixer.clipAction(new THREE.AnimationClip('Boss cycle', -1, asset.animations.flatMap(clip=>clip.tracks)))
    : action('Flying', 'Walk', 'Walking_A')!;
  const regalia = authored ? null : bossRegalia(model, type, walk, mixer);
  const run = action('Run', 'Running_A', 'Gallop') ?? walk;
  const idle = action('Idle') ?? walk;
  const attack =
    action(
      rig[0] === 'Rogue_Hooded' ? '1H_Ranged_Shooting' : '1H_Melee_Attack_Chop',
      'Attack',
      'Bite_InPlace'
    ) ?? idle;
  const serpent = type === 'bossSerpent' ? serpentMotion(model, group) : null;
  const effects = !authored || serpent ? null : type === 'bossDragon' || type === 'dragon'
    ? dragonEffects(model, type === 'dragon') : bossEffects(model, type as Enemy['type']);
  let current: THREE.AnimationAction | undefined;
  let lastX = NaN, lastY = NaN, still = 0, lastHp = Infinity, recoil = 0, yaw = NaN;
  function pose(
    u: Enemy | AlliedUnit, root: THREE.Object3D, tint: THREE.Color, blend: number,
    dt: number, road: Array<[number,number]>, time: number, reduced: boolean,
    opponent: AlliedUnit | undefined
  ) {
    const e = 'isBoss' in u ? u : null;
    const ally = 'attackTimer' in u ? u : null;
    if (!cadence) cadence = .93 + (Array.from(u.id).reduce((n,c)=>n+c.charCodeAt(0),0)%15)/100;
    const moved = Number.isFinite(lastX) && (lastX !== u.x || lastY !== u.y);
    still = moved ? 0 : still + dt;
    lastX = u.x;
    lastY = u.y;
    if (lastHp !== Infinity && u.hp < lastHp && (ally || (opponent && e?.hitFlash))) recoil = 1;
    else recoil = Math.max(0, recoil - dt / .19);
    lastHp = u.hp;

    // Sample on simulation time. The guard's counter clock also drives its opponent.
    const remaining = ally?.attackTimer ?? opponent?.counterMs ?? 0;
    const elapsed = (ally?.attackCooldown ?? 1050) - remaining;
    const engaged = ally ? ally.targetId : opponent;
    const striking = engaged && !moved && remaining > 0 && attack !== idle &&
      (remaining < windup || elapsed < recovery);
    const beat = elapsed < recovery ? elapsed / recovery : -remaining / windup;
    const heading = opponent ? Math.atan2(opponent.x - u.x, opponent.y - u.y) : root.rotation.y;
    const turn = heading - yaw;
    if (!Number.isFinite(yaw) || reduced || authored || (!ally && !opponent)) yaw = heading;
    else if (!e?.frozen && !e?.dying)
      yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * (striking ? 35 : 19)));
    group.position.copy(root.position);
    group.rotation.set(0, yaw, e?.dying ? root.rotation.z : 0, 'YXZ');
    group.scale.copy(root.scale);
    if (!e?.isFlying) group.position.y = 0.018;
    for (const [original, instance] of materials) {
      instance.color.copy(original.color).multiply(baseColor).lerp(tint, blend);
      instance.emissive.copy(original.emissive);
      if(authored && type==='bossTitan' && e && e.hp/e.maxHp<=.3) instance.emissive.addScalar(.02).r+=.22;

      instance.emissive.add(flash.copy(tint).multiplyScalar(blend * 0.68));
    }
    regalia?.update(e?.frozen || e?.dying ? 0 : dt, tint, blend);
    effects?.restore();
    const stationary = (!current && !moved) || still > .095;
    const next = striking ? attack : stationary ? idle : u.speed > 1.55 ? run : walk;
    if ((!e?.frozen && !e?.dying) || !current) {
      if (current !== next) {
        const fade = striking && beat >= 0 ? .035 : .095;
        current?.fadeOut(fade);
        next.reset().play();
        if (current) next.fadeIn(fade);
        if (next === idle || !current)
          next.time = ((u.walkCycle + (cadence - .93) * 6) % 1) * next.getClip().duration;
        current = next;
      }
      if (striking) {
        // The hooded rogue clip contains four releases. Use just the first.
        // For the knight rig the hand reaches full extension at 58% of the chop.
        const contact = ranged ? .018 : attack.getClip().name === '1H_Melee_Attack_Chop' ? .58 : .5;
        const finish = ranged ? .25 : 1;
        attack.time = attack.getClip().duration * (beat < 0
          ? contact * (1 + beat)
          : contact + (finish - contact) * beat);
        attack.timeScale = 0;
      } else {
        next.timeScale = authored ? THREE.MathUtils.clamp(u.speed, .75, 1.6)
          : cadence * (next === idle ? 1 : THREE.MathUtils.clamp(u.speed * (next === run ? .6 : 1), .5, 1.65));
      }
      // Keep transition durations independent of stride speed.
      mixer.update(dt);
    }
    if (!reduced && !authored && !e?.dying && !e?.frozen && (ally || opponent)) {
      const brace = striking && beat < 0 ? Math.sin(-beat * Math.PI) : 0;
      const drive = striking ? THREE.MathUtils.smoothstep(beat, -.28, 0) *
        (1 - THREE.MathUtils.smoothstep(beat, .12, 1)) : 0;
      const flinch = Math.sin(Math.PI * recoil * recoil);
      const weight = ranged ? -.045 : heavy ? .125 : .085;
      group.translateZ(drive * weight - brace * .03 - flinch * .05);
      group.rotation.x = drive * weight - brace * .055 - flinch * .105;
      group.rotation.y += (ranged ? .045 : .155) * (drive - brace);
      group.rotation.z = .04 * flinch;
    }
    if (effects && e) effects.update(e);
    if (serpent && e) serpent.update(e,road,time);
  }
  function dispose() {
    effects?.dispose();
    regalia?.dispose();
    group.removeFromParent();
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
    for (const piece of pike) {
      piece.geometry.dispose();
      (piece.material as THREE.Material).dispose();
    }
    for (const skeleton of skeletons) skeleton.dispose();
    for (const [original,m] of materials) {m.dispose();if(original.userData.owned)original.dispose();}
  }
  return { group, pose, dispose, seen: false };
}

// Keep the shared menu actors decoded across the transition into battle.
// Private rigs and animation mixers are still released with each world.
const common = new Set(["Mage","Knight","Rogue_Hooded","CubGoblin","CutDemon"]);
const shared = new Map<string,{asset:Promise<GLTF>, users:number, timer?:ReturnType<typeof setTimeout>}>();
function borrow(name:string,loader:GLTFLoader){
  let record=shared.get(name);
  if(!record){
    record={asset:loader.loadAsync('/art/units/'+name+'.glb'),users:0};
    shared.set(name,record);
  }
  clearTimeout(record.timer);
  record.users++;
  return record.asset;
}
function returnRig(name:string){
  const record=shared.get(name);
  if(!record||--record.users>0)return;
  record.timer=setTimeout(()=>{
    shared.delete(name);
    record.asset.then(freeAsset,()=>{});
  },12000);
}

export function makeUnitAssets(parent: THREE.Group, prepare?: (group: THREE.Group)=>void) {
  const loader = new GLTFLoader();
  const assets = new Map<string, GLTF | null>();
  const actors = new Map<string, ReturnType<typeof createActor>>();
  let disposed = false,
    previous = 0,
    dt = 0;
  function request(name: string) {
    if (assets.has(name) || typeof window === 'undefined') return;
    assets.set(name, null);
    const pending=common.has(name)?borrow(name,loader):
      loader.loadAsync((name.startsWith('bosses/')?'/art/':'/art/units/') + name + '.glb');
    pending.then(asset => {
        if (!disposed) assets.set(name, asset);
        else if(!common.has(name)) freeAsset(asset);
      })
      .catch(error => {
        if (!disposed) console.warn('Using procedural model for ' + name, error);
      });
  }
  request('Mage');request('Knight');request('Rogue_Hooded');request('CubGoblin');
  request('CutDemon');
  // Stage only the next boss, sharing its prepared rig with the eventual spawn.
  let staged: { type: Enemy['type']; actor: ReturnType<typeof createActor> } | undefined;
  function warmup(type: Enemy['type']){
    const rig=enemies[type];
    if(!rig?.[0].startsWith('bosses/'))return;
    request(rig[0]);
    const asset=assets.get(rig[0]);
    if(prepare && asset && !staged){
      const actor=createActor(asset,rig,type);
      staged={type,actor};
      prepare(actor.group);
    }
  }
  let road: Array<[number,number]> = [];
  const motion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const duels = new Map<string, AlliedUnit>();
  const targets = new Map<string, Enemy>();
  function begin(time: number, path: Array<[number,number]>, guards: AlliedUnit[], foes: Enemy[]) {
    targets.clear();
    if (guards.length) for (const foe of foes) targets.set(foe.id, foe);
    duels.clear();
    for (const guard of guards) {
      if (!guard.alive || !guard.targetId || guard.type === 'archer' || duels.has(guard.targetId)) continue;
      const foe = targets.get(guard.targetId);
      if (foe && !foe.isBoss && !foe.isFlying && Math.hypot(foe.x - guard.x, foe.y - guard.y) <= guard.range)
        duels.set(guard.targetId, guard);
    }
    road = path;
    dt = Math.max(0, Math.min(0.1, time - previous));
    previous = time;
    for (const actor of actors.values()) actor.seen = false;
  }
  function draw(u: Enemy | AlliedUnit, root: THREE.Object3D, tint: THREE.Color, blend: number) {
    if ('isBoss' in u && u.type==='splitterBoss' && !u.isBoss) return false;
    const rig = 'isBoss' in u ? enemies[u.type] : allies[u.type];
    if (!rig) return false;
    let actor = actors.get(u.id);
    if (!actor) {
      request(rig[0]);
      const asset = assets.get(rig[0]);
      if (!asset) return false;
      if(staged?.type===u.type){
        actor=staged.actor;
        staged=undefined;
      }else actor = createActor(asset, rig, u.type);
      actors.set(u.id, actor);
      parent.add(actor.group);
    }
    actor.seen = true;
    actor.pose(u, root, tint, blend, dt, road, previous, !!motion && motion.matches, duels.get(u.id));
    return true;
  }
  // The court herald keeps watch between the two gate towers.
  let herald:THREE.Object3D|undefined,heraldMixer:THREE.AnimationMixer|undefined;
  function court(z:number){
    const asset=assets.get('Mage');
    if(!asset)return;
    if(!herald){
      herald=clone(asset.scene);herald.scale.setScalar(.325);
      herald.rotation.y=-Math.PI*.58;
      heraldMixer=new THREE.AnimationMixer(herald);
      const idle=asset.animations.find(a=>a.name==='Idle');
      if(idle)heraldMixer.clipAction(idle).play();
      parent.add(herald);
    }
    herald.position.set(18.1,.02,z-.74);heraldMixer?.update(dt);
  }
  function end() {
    for (const [id, actor] of actors)
      if (!actor.seen) {
        actor.dispose();
        actors.delete(id);
      }
  }
  function dispose() {
    disposed = true;
    staged?.actor.dispose();
    heraldMixer?.stopAllAction();
    herald?.traverse(obj=>{if(obj instanceof THREE.SkinnedMesh)obj.skeleton.dispose()});
    herald?.removeFromParent();
    for (const actor of actors.values()) actor.dispose();
    actors.clear();
    for (const [name,asset] of assets) {
      if(common.has(name))returnRig(name);
      else if(asset)freeAsset(asset);
    }
    assets.clear();
  }
  return { begin, draw, end, dispose, warmup,court };
}
