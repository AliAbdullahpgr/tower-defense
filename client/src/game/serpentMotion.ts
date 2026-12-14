import * as T from 'three';
import { CELL_SIZE } from './constants';
import type {Enemy} from './types';

type Road = Array<[number, number]>;

// The 33 independent bind-space rings use +Z toward the head. Sample the
// road behind the current waypoint so a corner travels down the spine.
export function serpentMotion(model:T.Object3D, group:T.Group) {
  const get=(name:string)=>model.getObjectByName(name)!;
  const body=Array.from({length:33},(_,i)=>get('Coil'+i));
  const neck=[get('Throat1'),get('Throat2'),get('Throat3'),get('Head')];
  const jaw=get('Jaw');
  const anchors=[...body,...neck,jaw].map(node=>({node,p:node.position.clone(),q:node.quaternion.clone()}));
  const points=body.map(()=>new T.Vector3());
  const curve=new T.CatmullRomCurve3([
    [0,.2],[-.56,.05],[-.89,-.4],[-.48,-.88],[.34,-.85],[.9,-.4],[.95,.25],[.62,.68],[.21,.83]
  ].map(([x,z])=>new T.Vector3(x,0,z)));
  const table=body.map((_,i)=>curve.getPointAt(i/32));
  const a=new T.Vector2(),b=new T.Vector2(),c=new T.Vector2();
  const direction=new T.Vector3();
  let heading=0;
  const colors=new Map<T.MeshStandardMaterial,number>();
  model.traverse(o=>{if(o instanceof T.Mesh && o.material.emissive?.getHex())colors.set(o.material,o.material.emissiveIntensity)});
  function restore(){
    for(const {node,p,q} of anchors){node.position.copy(p);node.quaternion.copy(q)}
  }
  function update(e:Enemy, road:Road, previewTime = 0){
    restore();
    const clock=(e.bossTime??0)/1000;
    const t=road.length>1?clock:previewTime;
    const death=e.dying?T.MathUtils.clamp(1-e.dyingTimer/300,0,1):0;
    const shed=e.molted?1:0;
    const cycle=clock%4.8;
    const wind=Math.sin(Math.PI*T.MathUtils.clamp(cycle/.48,0,1))**2;
    const bite=Math.sin(Math.PI*T.MathUtils.clamp((cycle-.37)/.72,0,1))**2;
    const stride=model.scale.x*(.47+e.size/48);
    const ox=e.x/CELL_SIZE,oz=e.y/CELL_SIZE;
    // Positive distances run toward the tail. Round bends by blending
    // neighboring samples without cutting across the inside of the lane.
    function sample(d:number,out:T.Vector2){
      let x=ox,z=oz;
      for(let j=e.pathIndex;j>=0;j--){
        const dx=road[j][0]+.5-x,dz=road[j][1]+.5-z;
        const len=Math.hypot(dx,dz);
        if(len>.00001 && d<=len)return out.set(x+dx*d/len,z+dz*d/len);
        x+=dx;z+=dz;d-=len;
      }
      const dx=road[0][0]-road[1][0],dz=road[0][1]-road[1][1];
      return out.set(x+dx*d/Math.hypot(dx,dz),z+dz*d/Math.hypot(dx,dz));
    }
    if(road.length>1){
      sample(.47,a);
      const next=road[Math.min(road.length-1,e.pathIndex+1)];
      const dx=next[0]+.5-ox,dz=next[1]+.5-oz;
      const f=.47/Math.max(.47,Math.hypot(dx,dz));
      heading=Math.atan2(ox+dx*f-a.x,oz+dz*f-a.y);
      group.rotation.y=heading;
    }else heading=0;
    const cs=Math.cos(heading),sn=Math.sin(heading);
    const wave=(i:number)=>Math.sin(t*3.25-i*.355);
    const sway=.126*wave(0);
    for(let i=0;i<body.length;i++){
      const p=points[i],u=i/32;
      if(road.length>1){
        const d=4.45*u*stride;
        sample(Math.max(0,d-.33),a);sample(d,b);sample(d+.33,c);
        const dx=c.x-a.x,dz=c.y-a.y;
        const side=(.11+.13*Math.sin(Math.PI*u))*wave(i)/Math.max(.01,Math.hypot(dx,dz));
        const x=(b.x+(a.x+c.x-2*b.x)*.23-ox-dz*side)/stride;
        const z=(b.y+(a.y+c.y-2*b.y)*.23-oz+dx*side)/stride;
        p.set(x*cs-z*sn,0,x*sn+z*cs+.2*(1-u));
      }else{
        p.copy(table[i]);
        p.x+=.095*wave(i);
        p.z+=.081*Math.sin(t*2-i*.27);
      }
      p.y=anchors[i].p.y+.024*(1+wave(i))+.13*u**6*(1+Math.sin(4*t));
      if(i===0)p.x=sway;
      body[i].position.copy(p);
    }
    for(let i=0;i<body.length;i++){
      direction.subVectors(points[Math.max(0,i-1)],points[Math.min(32,i+1)]);
      body[i].rotation.set(-Math.atan2(direction.y,Math.hypot(direction.x,direction.z)),Math.atan2(direction.x,direction.z),0,'YXZ');
    }
    for(let j=0;j<neck.length;j++){
      const node=neck[j],u=(j+1)/4;
      node.position.x=.13*Math.sin(t*3.25+.55*u)+.09*u*Math.sin(1.9*t);
      node.position.y+=u*(.049*Math.sin(3*t)+.11*wind-.29*bite-.83*death);
      node.position.z+=u*u*(.56*bite-.21*wind+.42*death);
      node.rotation.set(u*(.33*bite-.19*wind+.61*death),u*.2*Math.cos(t*3.25),u*.08*Math.sin(t*2),'YXZ');
    }
    jaw.rotation.x=.07+.065*Math.sin(t*5)+.27*wind+.52*bite;
    colors.forEach((base,m)=>m.emissiveIntensity=base*(1+wind+2*bite+shed*(.6+.34*Math.sin(t*7))));
  }
  return {update};
}
