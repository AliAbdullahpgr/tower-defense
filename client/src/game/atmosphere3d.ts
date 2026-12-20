import * as T from "three";
import type { GameEngineState } from "./engine";
import { weatherFor } from "./weather";

// One GPU pass for a wrapping volume of slanted streaks or wind-blown flakes.
// The ground pass uses a fixed pool of expanding circles along the actual road.
export function createAtmosphere(scene: T.Scene) {
  const geo = new T.BufferGeometry();
  const count = 1344;
  const coords = new Float32Array(count * 6);
  const ends = new Float32Array(count * 2);
  const fract = (v: number) => v - Math.floor(v);
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < 2; j++) {
      const k = i * 2 + j;
      coords[k * 3] = fract(i * 0.75487766) * 25 - 3;
      coords[k * 3 + 1] = fract(i * 0.569840291) * 10;
      coords[k * 3 + 2] = fract(Math.sin(i * 3.137) * 531.1) * 20 - 4;
      ends[k] = j;
    }
  }
  geo.setAttribute("position", new T.BufferAttribute(coords, 3));
  geo.setAttribute("tip", new T.BufferAttribute(ends, 1));
  const uniforms = {
    clock: { value: 0 },
    density: { value: 0 },
    snow: { value: 0 },
  };
  const drops = new T.LineSegments(
    geo,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
      attribute float tip;
      uniform float clock,snow,density;
      varying float strength;
      void main(){
        vec3 p=position;
        float t=clock*(.86+.13*sin(p.x*18.));
        p.y=mod(p.y-t*mix(6.7,.82,snow),10.);
        p.x+=sin(t*.7+p.z*.44)*.46+snow*.41*sin(p.y+position.x)-p.y*.24;
        p+=tip*mix(vec3(-.052,.23,.021),vec3(-.021,.027,.008),snow);
        strength=density*(1.-smoothstep(4.,9.,p.y))*mix(.35-.24*tip,.81,snow);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `
      varying float strength;
      void main(){gl_FragColor=vec4(.87,.96,1.,strength);}`,
    })
  );
  drops.frustumCulled = false;
  const ripples = new T.InstancedMesh(
    new T.RingGeometry(0.83, 1, 12).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0xc7eeff,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    }),
    36
  );
  ripples.frustumCulled = false;
  const transform = new T.Matrix4();
  scene.add(drops, ripples);
  const clear = new T.Color(0x52493e),
    wet = new T.Color(0xabc7db);
  let cells: number[][] = [],
    map = "",
    amount = 0,
    clock = 0;
  function update(
    s: GameEngineState,
    delta: number,
    reduced: boolean,
    road?: T.MeshPhongMaterial
  ) {
    const wave = s.stats.wave + Number(!s.waveInProgress);
    const weather = s.trial ? "Clear" : weatherFor(s.mapId, wave);
    const cold = s.mapId === "gauntlet" || s.mapId === "starfall";
    amount = T.MathUtils.damp(amount, weather === "Clear" ? 0 : 1, 1.25, delta);
    clock += delta;
    if (road) {
      road.specular.lerpColors(clear, wet, amount);
      road.shininess = 19 + amount * 38;
    }
    drops.visible = !reduced && amount > 0.01;
    ripples.visible = drops.visible && !cold;
    if (!drops.visible) return amount;
    uniforms.clock.value = clock;
    uniforms.density.value = amount * (0.87 + 0.13 * Math.sin(clock * 1.7));
    uniforms.snow.value = cold ? 1 : 0;
    if (ripples.visible) {
      if (map !== s.mapId) {
        map = s.mapId;
        cells = Array.from(s.pathCells, k => k.split(",").map(Number));
      }
      ripples.material.opacity = amount * 0.45;
      for (let i = 0; i < ripples.count; i++) {
        const t = clock * 1.9 + i * 0.73;
        const slot = i * 17 + Math.floor(t) * 7;
        const [x, z] = cells[slot % cells.length];
        const r = 0.03 + 0.14 * fract(t);
        transform
          .makeScale(r, 1, r)
          .setPosition(
            x + 0.5 + 0.27 * Math.sin(slot),
            0.034,
            z + 0.5 + 0.25 * Math.cos(slot)
          );
        ripples.setMatrixAt(i, transform);
      }
      ripples.instanceMatrix.needsUpdate = true;
    }
    return amount;
  }
  return {
    update,
    dispose() {
      drops.removeFromParent();
      geo.dispose();
      drops.material.dispose();
      ripples.removeFromParent();
      ripples.geometry.dispose();
      ripples.material.dispose();
      ripples.dispose();
    },
  };
}
