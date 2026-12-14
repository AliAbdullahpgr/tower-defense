import * as T from 'three';
import {bossInfo, bossPhase} from './bosses';
import type {Enemy} from './types';

// Secondary motion is evaluated in local rig space after the Blender cycle.
export function bossEffects(model:T.Object3D, type: Enemy['type']) {
  const joints = new Map<string,T.Object3D>();
  const glow = new Map<T.MeshStandardMaterial,number>();
  model.traverse(o=>{
    joints.set(o.name,o);
    if(o instanceof T.Mesh && o.material.emissive?.getHex()) glow.set(o.material,o.material.emissiveIntensity);
  });
  const tracks = new Map<T.Object3D,T.Quaternion>();
  const bone = (key:string) => joints.get(T.PropertyBinding.sanitizeNodeName(key));
  function pitch(key:string,angle:number){
    const node=bone(key);
    if(!node)return;
    if(!tracks.has(node)) tracks.set(node,new T.Quaternion());
    tracks.get(node)!.copy(node.quaternion);
    node.rotateX(angle);
  }
  const accent = new T.Color(bossInfo(type)?.accent);
  const points=new T.BufferGeometry();
  const positions=new T.BufferAttribute(new Float32Array(32*3),3);
  points.setAttribute('position',positions);
  const material=new T.PointsMaterial({color:accent,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,size:2,sizeAttenuation:false});
  const motes=new T.Points(points,material);
  motes.frustumCulled=false;
  model.add(motes);
  function restore(){
    tracks.forEach((q,o)=>o.quaternion.copy(q));
    model.rotation.x=0;
    model.position.setScalar(0);
  }
  function update(e:Enemy){
    const t=(e.bossTime??0)*.001;
    const phase=bossPhase(e);
    const surge = ['Hunting rush','Prismatic guard','Ghost stride','Core rupture','Diving','Shed skin'].includes(phase)
      || e.hp/e.maxHp <= .3;
    const death=e.dying?T.MathUtils.clamp(1-e.dyingTimer/300,0,1):0;
    const rage=surge&&!e.dying?1:0;
    const pulse=(delay=0)=>e.dying?0:Math.sin(Math.PI*T.MathUtils.clamp((t%4.8-delay)/1.2,0,1))**2;
    const strike=pulse();
    const flare=rage*(.8+.2*Math.sin(t*8));
    const size=model.scale.x;
    const reach = type==='bossQuadrupedWolf'?.37:.17;
    model.position.z=reach*strike;
    model.rotation.x=death*.75;
    switch(type){
      case 'bossTitan':
        pitch('Gauntlet1',-1.25*strike);
        pitch('Gauntlet-1',-.86*pulse(.22));
        pitch('Crown',.32*strike+.65*death);
        break;
      case 'splitterBoss':
        ['Dawn','Crown','Dusk'].forEach((head,i)=>{
          const bite=pulse(.21*i);
          pitch(head+'.Neck2',.31*bite+.54*death);
          pitch(head+'.Skull',-.42*bite-.15*flare);
          pitch(head+'.Jaw',.52*bite+.22*flare);
        });
        break;
      default: {
        const rear=type==='bossQuadrupedHorse'||type==='bossQuadrupedBear';
        const roar=type==='bossQuadrupedLion'||type==='bossQuadrupedWolf';
        if(rear){
          model.rotation.x-=.42*strike;
          model.position.y=.28*strike;
          pitch('Fore.L',-.6*strike);
          pitch('Fore.R',-.45*strike);
          pitch('LFore.Upper',-.54*strike);
          pitch('RFore.Upper',-.79*strike);
        }
        pitch('Head',(roar?-.54:rear?.24:.4)*strike+.55*death-.14*flare);
        pitch('Jaw',.54*strike+.19*flare);
        pitch('Neck',-.18*strike+.37*death);
        break;
      }
    }
    glow.forEach((base,m)=>m.emissiveIntensity=base*(1+flare*1.7+strike*.65)*(1-death));
    motes.visible=!e.frozen && !!(strike>.02||rage||death);
    if(!motes.visible)return;
    material.opacity=Math.min(.94,.76*strike+flare+.95*death);
    for(let i=0;i<32;i++){
      const a=i*2.4+t*2, u=(i*.618+t*.72)%1;
      const r=(.46+.38*u+.34*death)/size;
      const shield=type==='bossQuadrupedLion'||type==='bossQuadrupedStoneBear';
      positions.setXYZ(i,r*Math.sin(a),(shield?.7+.6*Math.cos(a*3):1.52*u)/size,
        r*Math.cos(a)-(type==='bossQuadrupedHorse'?1.4*u:0));
    }
    positions.needsUpdate=true;
  }
  return {restore,update,dispose(){points.dispose();material.dispose();}};
}
