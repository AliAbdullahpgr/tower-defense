import { expect, test } from 'vitest';
import * as T from 'three';
import { serpentMotion } from '../../client/src/game/serpentMotion';
import { CELL_SIZE } from '../../client/src/game/constants';
import type { Enemy } from '../../client/src/game/types';

test('Nyxara follows a right angle, holds still on freeze and trails the head', () => {
  const group = new T.Group(), model = new T.Group();
  group.add(model);
  model.scale.setScalar(.82);
  for(const name of [...Array.from({length:33},(_,i)=>'Coil'+i),'Throat1','Throat2','Throat3','Head','Jaw']){
    const b = new T.Bone();
    b.name=name;
    model.add(b);
  }
  const motion=serpentMotion(model,group);
  const road: Array<[number,number]> = [[0,0],[6,0],[6,8]];
  const e = {size:48,x:6.5*CELL_SIZE,y:2.5*CELL_SIZE,pathIndex:1,bossTime:2000} as Enemy;
  motion.update(e,road);
  const tail=model.getObjectByName('Coil32')!;
  expect(tail.position.x).toBeLessThan(-2);
  expect(tail.position.z).toBeCloseTo(-2/(.82*1.47),0);
  const before=tail.position.clone();
  e.frozen=true;
  motion.update(e,road);
  expect(tail.position.equals(before)).toBe(true);
  e.frozen=false;
  e.y=7.5*CELL_SIZE;
  e.bossTime=6000;
  motion.update(e,road);
  expect(Math.abs(tail.position.x)).toBeLessThan(.3);
  expect(tail.position.z).toBeLessThan(-4);
  for(let i=1;i<=32;i++){
    const p=model.getObjectByName('Coil'+i)!.position;
    expect(p.distanceTo(model.getObjectByName('Coil'+(i-1))!.position)).toBeLessThan(.32);
  }
});
