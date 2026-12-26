import { watch } from "./watch";
import { SFX } from "./audio";
import { bossInfo, bossPhase } from "./bosses";
import { createKingdom } from "./kingdom";
import { createAtmosphere } from "./atmosphere3d";
import { createCourt } from "./court3d";
import * as T from "three";
import { terrain3d } from "./terrain3d";
import { makeTowers } from "./towers3d";
import { makeUnits } from "./units3d";
import type { GameEngineState as State } from "./engine";
import {
  TOWER_DEFINITIONS,
  CELL_SIZE as C,
  CANVAS_WIDTH as W,
  CANVAS_HEIGHT as H,
} from "./constants";
import { drawWaveAnnouncement } from "./renderer";

function release(group: T.Group) {
  const resources = new Set<{ dispose(): void }>();
  group.traverse(obj => {
    if (
      !(
        obj instanceof T.Mesh ||
        obj instanceof T.Line ||
        obj instanceof T.Points
      )
    )
      return;
    if (obj instanceof T.InstancedMesh) resources.add(obj);
    resources.add(obj.geometry);
    for (const mat of [obj.material].flat()) {
      resources.add(mat);
      for (const value of Object.values(mat))
        if (value instanceof T.Texture) resources.add(value);
    }
  });
  resources.forEach(r => r.dispose());
}

export function createWorld(canvas: HTMLCanvasElement) {
  const alpha = !canvas.hasAttribute("data-field");
  const gl = canvas.getContext("webgl2", { antialias: true, alpha });
  if (!gl) return null;
  const renderer = new T.WebGLRenderer({
    canvas,
    context: gl,
    alpha,
    antialias: true,
  });
  // Project into logical HUD pixels independently of the GPU drawing buffer.
  let expandX = 1,
    expandY = 1;
  let resolution = alpha ? 1 : 0.8,
    lastSample = 0,
    frames = 0,
    slow = 0,
    fast = 0,
    shadowFrame = 0;
  const stats = new URLSearchParams(location.search).has("fps");
  const diagnostics = stats && !alpha ? document.createElement("output") : null;
  const gpu = diagnostics && gl.getExtension("WEBGL_debug_renderer_info");
  const gpuName = gpu ? gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL) : "";
  if (diagnostics) {
    diagnostics.style.cssText =
      "position:absolute;left:6px;top:6px;background:#102531eb;color:white;padding:5px 9px;font:12px monospace;z-index:2;pointer-events:none;max-width:90%";
    diagnostics.textContent = "Measuring frames…";
    canvas.parentElement!.append(diagnostics);
  }
  let previousFrame = 0;
  const durations: number[] = [];
  function resize() {
    const w = canvas.clientWidth || W,
      h = canvas.clientHeight || H;
    const ratio = w / h;
    expandX = Math.max(1, ratio / (W / H));
    expandY = Math.max(1, W / H / ratio);
    if (canvas.hasAttribute("data-field")) {
      expandX = w / (canvas.parentElement!.clientWidth || w);
      expandY = h / (canvas.parentElement!.clientHeight || h);
    }
    const density =
      resolution * Math.min(window.devicePixelRatio, 1.18, 1280 / w, 925 / h);
    renderer.setSize(Math.round(w * density), Math.round(h * density), false);
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  const atmosphere = alpha ? null : createAtmosphere(scene);
  const overcast = new T.Color(0x819ab8);
  const shade = new T.Color(0xcde1ff);
  let lastLight = performance.now();
  if (!alpha) scene.background = new T.Color(0xbce3eb);
  // Screen-space aerial perspective behind the cloud deck. No texture fetches.
  const horizon = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthWrite: false,
      uniforms: { sky: { value: scene.background }, time: { value: 0 } },
      vertexShader:
        "varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}",
      fragmentShader: `
      varying vec2 v;uniform vec3 sky;uniform float time;
      void main(){
        float drift=sin(v.x*14.+time)*.014+cos(v.x*23.-time*.7)*.011;
        float light=smoothstep(.32,.91,v.y+drift);
        float halo=exp(-9.*distance(v,vec2(.69,.74)));
        vec3 tint=mix(sky*vec3(.12,.21,.32),sky*1.12,light)+halo*vec3(.24,.18,.09);
        gl_FragColor=vec4(tint,1.);
        #include <colorspace_fragment>
      }`,
    })
  );
  horizon.frustumCulled = false;
  horizon.renderOrder = 1000;
  if (!alpha) scene.add(horizon);
  // Keep the cloud layer below the islands and batch its lobes into one draw.
  const vapor = document.createElement("canvas");
  vapor.width = 128;
  vapor.height = 96;
  const vc = vapor.getContext("2d")!;
  for (let i = 0; i < 24; i++) {
    const x = 63 + 27 * Math.sin(i * 2.51),
      y = 48 + 15 * Math.cos(i * 1.32),
      r = 21 + 9 * Math.cos(i * 3);
    const g = vc.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, y > 48 ? "#afd1eb73" : "#ffffff94");
    g.addColorStop(0.54, "#dbe8f546");
    g.addColorStop(1, "#eefaff00");
    vc.fillStyle = g;
    vc.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const mistMap = new T.CanvasTexture(vapor);
  mistMap.colorSpace = T.SRGBColorSpace;
  const vaporMaterial = new T.MeshBasicMaterial({
    map: mistMap,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  vaporMaterial.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <project_vertex>",
      `
      vec4 mvPosition=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
      mvPosition.xy+=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
      gl_Position=projectionMatrix*mvPosition;`
    );
  };
  const clouds = new T.InstancedMesh(
    new T.PlaneGeometry(5.4, 5.2),
    vaporMaterial,
    42 * 6
  );
  const puff = new T.Object3D();
  for (let i = 0; i < 42; i++) {
    const x = ((i * 17.47) % 56) - 19,
      z = ((i * 9.33) % 48) - 24,
      r = 0.55 + (i % 5) * 0.17;
    for (let j = 0; j < 6; j++) {
      const size = r * (0.64 + 0.48 * Math.sin(j * 0.63));
      puff.position.set(
        x + (j - 3) * r,
        -5 - (i % 3) * 1.4 + Math.sin(j * 4) * 0.25,
        z + Math.sin(j * 2)
      );
      puff.scale.set(size * 1.56, size * 0.76, size);
      puff.updateMatrix();
      clouds.setMatrixAt(i * 6 + j, puff.matrix);
      clouds.setColorAt(
        i * 6 + j,
        new T.Color([0xd7f1f6, 0xe8f8fb, 0xfaffff][i % 3])
      );
    }
  }
  if (!alpha) scene.add(clouds);
  const camera = new T.PerspectiveCamera(31, W / H, 0.1, 130);
  const wideCamera = new T.PerspectiveCamera();
  const ray = new T.Raycaster(),
    pointer = new T.Vector2();
  const floor = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let start = performance.now();
  let manual = false;
  function ring(inner: number, outer: number, opacity: number) {
    const mesh = new T.Mesh(
      new T.RingGeometry(inner, outer, 96),
      new T.MeshBasicMaterial({
        transparent: true,
        opacity,
        depthWrite: false,
        side: T.DoubleSide,
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    scene.add(mesh);
    return mesh;
  }
  const radius = ring(0.987, 1, 0.91),
    shock = ring(0.955, 1, 0.95),
    portal = ring(0.958, 1, 0.95),
    heroRing = ring(0.39, 0.455, 0.99),
    wardRing = ring(1.39, 1.45, 0.8),
    targetRing = ring(0.42, 0.49, 1),
    bossRing = ring(0.94, 1, 0.98),
    spellRing = ring(0.965, 1, 0.82),
    halo = ring(0, 1, 0.105),
    foot = ring(0.44, 0.51, 0.96);
  const flash = new T.PointLight(0xa7ecff, 0, 18);
  const bolts = new T.InstancedMesh(
    new T.CylinderGeometry(1, 1, 1, 5),
    new T.MeshBasicMaterial({ color: 0xe4fbff }),
    12 * 10 + 36
  );
  bolts.count = 0;
  bolts.frustumCulled = false;
  const segment = new T.Object3D(),
    up = new T.Vector3(0, 1, 0),
    fromBolt = new T.Vector3(),
    toBolt = new T.Vector3(),
    axis = new T.Vector3();
  scene.add(flash, bolts);

  const sun = new T.DirectionalLight(0xffefd0, 2.15);
  sun.target.position.set(9, 0, 6);
  sun.position.set(-3, 12, 13);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -12,
    right: 12,
    top: 12,
    bottom: -12,
    near: 0.5,
    far: 38,
  });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.018;
  sun.shadow.bias = -0.0003;
  const glowGeometry = new T.BufferGeometry();
  const centers = new T.BufferAttribute(new Float32Array(512 * 3), 3);
  const hues = new T.BufferAttribute(new Float32Array(512 * 3), 3);
  glowGeometry.setAttribute("position", centers);
  glowGeometry.setAttribute("color", hues);
  const glow = new T.Points(
    glowGeometry,
    new T.ShaderMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { pixels: { value: 1 } },
      vertexShader: `uniform float pixels; varying vec3 tint; void main(){
      tint=color;vec4 p=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*p;gl_PointSize=clamp(pixels/-p.z,3.,158.);
    }`,
      fragmentShader: `varying vec3 tint;void main(){float d=length(gl_PointCoord-.5)*2.;
      float a=max(0.,1.-d);gl_FragColor=vec4(tint,a*a*.64+pow(a,9.)*.35);}`,
    })
  );
  glow.frustumCulled = false;
  scene.add(glow);
  let lamps = 0;
  function shine(
    x: number,
    y: number,
    z: number,
    hex: number,
    intensity: number
  ) {
    if (lamps >= centers.count) return;
    centers.setXYZ(lamps, x, y, z);
    color.setHex(hex).multiplyScalar(intensity);
    hues.setXYZ(lamps++, color.r, color.g, color.b);
  }
  const twilight = new T.Color(0x344661);
  const mist = new T.FogExp2(0xd3e7ec, 0.008);
  if (!alpha) scene.fog = mist;
  const sunset = new T.Color(0xff9557),
    noon = new T.Color(0xffdda2);
  const kingdom = createKingdom();
  const court = createCourt();
  scene.add(court.mesh);
  scene.add(kingdom.group);
  const units = makeUnits(
      false,
      alpha
        ? undefined
        : group => {
            // Precompile the actual materials (including lights and fog) between waves.
            group.updateMatrixWorld(true);
            renderer.compile(group, camera, scene);
          }
    ),
    towers = makeTowers();
  const sparks = new T.InstancedMesh(
    new T.IcosahedronGeometry(1),
    new T.MeshBasicMaterial(),
    2048
  );
  sparks.frustumCulled = false;
  sparks.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(
    sun,
    sun.target,
    new T.HemisphereLight(0xb5d7ff, 0x866477, 1.22),
    units.group,
    towers.group,
    sparks
  );
  // Match the steeper phone overview to the logical HUD rectangle. The
  // same camera projects labels, pick rays and the expanded WebGL view.
  const portrait = window.matchMedia("(orientation: portrait)");
  const home = () =>
    !alpha && portrait.matches
      ? { angle: -3, tilt: 31, zoom: 1.18 }
      : { angle: -13, tilt: 48, zoom: 1.12 };
  let overview = home();
  function orient() {
    const next = home();
    if (
      !flight &&
      !reveal &&
      !turn &&
      !tracking &&
      zoom === overview.zoom &&
      angle === overview.angle &&
      tilt === overview.tilt
    ) {
      ({ angle, tilt, zoom } = next);
      position();
    }
    overview = next;
  }
  portrait.addEventListener?.("change", orient);
  let land: T.Group | undefined,
    map = "",
    time = 0,
    angle = overview.angle,
    tilt = overview.tilt,
    zoom = overview.zoom;
  const point = new T.Vector3(),
    matrix = new T.Matrix4(),
    color = new T.Color();

  const focus = new T.Vector3(9, 0, 6);
  function project(x: number, y: number, h = 0) {
    point.set(x / C, h, y / C).project(camera);
    return { x: ((point.x + 1) * W) / 2, y: ((1 - point.y) * H) / 2 };
  }
  function position() {
    const a = (angle * Math.PI) / 180,
      b = (tilt * Math.PI) / 180;
    // Solve for the closest dolly distance that frames every map corner.
    const tan = Math.tan(T.MathUtils.degToRad(camera.fov / 2));
    let distance = 0;
    for (const x of [-9.45, 11.32])
      for (const z of [-6.45, 6.45]) {
        const across = x * Math.cos(a) - z * Math.sin(a),
          forward = x * Math.sin(a) + z * Math.cos(a);
        const depth = forward * Math.sin(b);
        distance = Math.max(
          distance,
          depth + Math.abs(across) / (tan * camera.aspect),
          depth + Math.abs(forward * Math.cos(b)) / tan
        );
      }
    // At close range the map corners no longer determine the orbit radius.
    distance = T.MathUtils.lerp(
      distance,
      32,
      T.MathUtils.smoothstep(zoom, 1.15, 2.4)
    );
    camera.position
      .setFromSphericalCoords(distance / Math.min(zoom, 5.6), b, a)
      .add(focus);
    camera.zoom = Math.max(1, zoom / 5.6);
    camera.lookAt(focus);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  position();
  function pick(x: number, y: number) {
    pointer.set((x / W) * 2 - 1, 1 - (y / H) * 2);
    ray.setFromCamera(pointer, camera);
    const p = ray.ray.intersectPlane(floor, point);
    return p ? { x: p.x * C, y: p.z * C } : { x: -C, y: -C };
  }
  let turn: { start: number; angle: number } | undefined;
  let flight:
    | {
        start: number;
        origin: T.Vector3;
        target: T.Vector3;
        yaw: number;
        delta: number;
        pitch: number;
        endPitch: number;
        from: number;
        to: number;
      }
    | undefined;
  let tracking: string | undefined;
  function travel(
    x: number,
    z: number,
    yaw: number,
    pitch: number,
    magnification: number,
    id?: string
  ) {
    takeControl();
    manual = true;
    turn = undefined;
    yawLeft = pitchLeft = zoomLeft = 0;
    tracking = id;
    const delta = T.MathUtils.euclideanModulo(yaw - angle + 180, 360) - 180;
    flight = {
      start: performance.now(),
      origin: focus.clone(),
      target: new T.Vector3(x, 0, z),
      yaw: angle,
      delta,
      pitch: tilt,
      endPitch: pitch,
      from: zoom,
      to: magnification,
    };
  }
  function zone(s: State, key: string) {
    if (key === "v") {
      const unit =
        s.enemies.find(e => e.id === s.priorityId && e.alive && !e.dying) ??
        s.enemies.find(e => e.isBoss && e.alive && !e.dying) ??
        s.alliedUnits.find(u => u.id === "captain" && u.alive);
      if (unit)
        travel(
          unit.x / C,
          unit.y / C,
          angle,
          63,
          "isBoss" in unit && unit.isBoss ? 2.65 : 3.35,
          unit.id
        );
      return;
    }
    const road = s.waypoints;
    const i =
      key === "z"
        ? 0
        : key === "c"
          ? road.length - 1
          : Math.floor(road.length / 2);
    const [x, z] = road[i],
      [nx, nz] = road[i === road.length - 1 ? i - 1 : i + 1];
    const mid = key === "x";
    travel(
      x + 0.5 + (nx - x) * (mid ? 0.5 : 0.24),
      z + 0.5 + (nz - z) * (mid ? 0.5 : 0.24),
      mid ? -32 : (Math.atan2(nx - x, nz - z) * 180) / Math.PI + 24,
      mid ? 19 : 62,
      mid ? 1.75 : 2.95
    );
  }
  function landmark(s: State, x: number, y: number) {
    if (zoom <= 2.2 && !tracking) {
      const road = s.waypoints;
      for (const [key, i] of [
        ["z", 0],
        ["c", road.length - 1],
        ["x", Math.floor(road.length / 2)],
      ] as const) {
        const [col, row] = road[i];
        if (Math.hypot(x / C - col - 0.5, y / C - row - 0.5) < 1.45) {
          zone(s, key);
          return;
        }
      }
    }
    inspect(x, y);
  }
  function inspect(x: number, y: number) {
    if (zoom > 2.2 || tracking)
      travel(9, 6, overview.angle, overview.tilt, overview.zoom);
    else travel(x / C, y / C, angle, 61, 3.45);
  }
  // Only an idle overview gets the entrance shot. Any input takes the
  // camera back immediately, including a pointer-down before a drag begins.
  let lastInput = -Infinity;
  let shown: string | undefined;
  const struck = new WeakSet<object>();
  const shattered = new WeakSet<object>();
  let reveal:
    | { origin: T.Vector3; angle: number; zoom: number; tilt: number }
    | undefined;
  function takeControl() {
    lastInput = performance.now();
    reveal = undefined;
  }
  function flip() {
    yawLeft = pitchLeft = zoomLeft = 0;
    takeControl();
    flight = tracking = undefined;
    manual = true;
    if (reduced.matches) {
      angle += 180;
      position();
      return;
    }
    turn = { start: performance.now(), angle };
  }
  function reset() {
    yawLeft = pitchLeft = zoomLeft = 0;
    takeControl();
    flight = tracking = undefined;
    turn = undefined;
    manual = true;
    focus.set(9, 0, 6);
    ({ zoom, angle, tilt } = overview);
    position();
  }
  let yawLeft = 0,
    pitchLeft = 0,
    zoomLeft = 0,
    anchorX = 0,
    anchorY = 0;
  function gesture(
    x: number,
    y: number,
    dx: number,
    dy: number,
    scale = 1,
    yaw = 0,
    pitch = 0
  ) {
    manual = true;
    turn = undefined;
    flight = tracking = undefined;
    takeControl();
    if (reduced.matches || dx || dy) {
      yawLeft = pitchLeft = zoomLeft = 0;
      applyGesture(x, y, dx, dy, scale, yaw, pitch);
      return;
    }
    anchorX = x;
    anchorY = y;
    yawLeft += yaw;
    pitchLeft += pitch;
    zoomLeft += Math.log(scale);
  }
  function applyGesture(
    x: number,
    y: number,
    dx: number,
    dy: number,
    scale = 1,
    yaw = 0,
    pitch = 0
  ) {
    manual = true;
    turn = undefined;
    flight = tracking = undefined;
    takeControl();
    const before = pick(x - dx, y - dy);
    zoom = T.MathUtils.clamp(zoom * scale, 0.58, 10);
    angle += yaw;
    tilt = T.MathUtils.clamp(tilt + pitch, 9, 73);
    position();
    const after = pick(x, y);
    focus.x = T.MathUtils.clamp(focus.x + (before.x - after.x) / C, -4, 22);
    focus.z = T.MathUtils.clamp(focus.z + (before.y - after.y) / C, -3, 15);
    position();
  }
  function spark(x: number, y: number, h: number, r: number, tint: string) {
    if (sparks.count >= 2048) return;
    matrix.makeScale(r, r, r).setPosition(x / C, h, y / C);
    sparks.setMatrixAt(sparks.count, matrix);
    sparks.setColorAt(sparks.count++, color.set(tint));
  }
  function render(
    s: State,
    dt: number,
    ctx: CanvasRenderingContext2D,
    preview?: Parameters<typeof towers.update>[2]
  ) {
    if (map !== s.mapId) {
      if (land) {
        scene.remove(land);
        release(land);
      }
      land = terrain3d(s, !alpha);
      scene.add(land);
      map = s.mapId;
    }
    const stamp = performance.now();
    if (yawLeft || pitchLeft || zoomLeft) {
      const f = 1 - Math.exp(-Math.min(70, stamp - lastLight) / 45);
      const ease =
        Math.abs(yawLeft) + Math.abs(pitchLeft) + 100 * Math.abs(zoomLeft) <
        0.025
          ? 1
          : f;
      applyGesture(
        anchorX,
        anchorY,
        0,
        0,
        Math.exp(zoomLeft * ease),
        yawLeft * ease,
        pitchLeft * ease
      );
      yawLeft *= 1 - ease;
      pitchLeft *= 1 - ease;
      zoomLeft *= 1 - ease;
    }
    const elapsed = (stamp - start) / 1000;
    const leader = s.arrivalId
      ? s.enemies.find(e => e.id === s.arrivalId)
      : undefined;
    const entering =
      leader &&
      !leader.dying &&
      !leader.reached &&
      leader.alive &&
      !leader.frozen;
    const arrivalProgress = entering ? (leader.bossTime ?? 0) / 1850 : 1;
    // Stage the final collapse only while the road is clear.
    const falling = s.enemies.find(
      e => e.isBoss && e.dying && e.dyingTimer > 0
    );
    const subject = falling ?? (arrivalProgress < 1 ? leader : undefined);
    const progress = falling ? 1 - falling.dyingTimer / 300 : arrivalProgress;
    const shot = subject && (falling ? "fall:" : "rise:") + subject.id;
    const solo =
      falling &&
      !s.spawnQueue.length &&
      !s.enemies.some(e => e.alive && !e.dying && !e.reached);
    if (subject && shot !== shown) {
      shown = shot;
      if (
        !alpha &&
        !reduced.matches &&
        progress < 0.25 &&
        stamp - lastInput > 1100 &&
        !flight &&
        !turn &&
        !tracking &&
        !s.command &&
        !s.selectedTowerId &&
        !s.selectedTowerType &&
        zoom <= 1.2 &&
        focus.distanceToSquared(point.set(9, 0, 6)) < 1 &&
        (falling
          ? solo
          : !s.enemies.some(
              e =>
                e !== leader &&
                e.alive &&
                !e.dying &&
                e.pathIndex >= s.waypoints.length - 2
            ))
      ) {
        manual = true;
        reveal = { origin: focus.clone(), angle, tilt, zoom };
      }
    }
    if (reveal) {
      const f = reveal;
      if (!subject || progress >= 1 || reduced.matches) {
        focus.copy(f.origin);
        angle = f.angle;
        tilt = f.tilt;
        zoom = f.zoom;
        reveal = undefined;
      } else if (s.command || s.selectedTowerType || s.selectedTowerId)
        takeControl();
      else {
        const k =
          T.MathUtils.smoothstep(progress, 0, 0.34) *
          (1 - T.MathUtils.smoothstep(progress, 0.68, 1));
        focus.lerpVectors(
          f.origin,
          point.set(subject.x / C, falling ? 0.55 : 0.87, subject.y / C),
          k
        );
        angle =
          f.angle + (falling ? -21 - progress * 11 : 47 + progress * 19) * k;
        tilt = T.MathUtils.lerp(f.tilt, falling ? 56 : 70, k);
        zoom = T.MathUtils.lerp(f.zoom, falling ? 2.45 : 3.08, k);
      }
      position();
    }
    if (s.selectedTowerType || s.command) {
      manual = true;
      flight = tracking = undefined;
    }
    if (tracking) {
      const unit =
        s.enemies.find(
          e => e.id === tracking && e.alive && !e.dying && !e.reached
        ) ?? s.alliedUnits.find(u => u.id === tracking && u.alive);
      if (
        !unit &&
        !s.enemies.some(e => e.id === tracking && e.dying && e.isBoss)
      )
        travel(9, 6, overview.angle, overview.tilt, overview.zoom);
      else if (!unit) {
        /* hold a followed boss for the collapse */
      } else if (flight) flight.target.set(unit.x / C, 0, unit.y / C);
      else {
        focus.x = unit.x / C;
        focus.z = unit.y / C;
        position();
      }
    }
    if (flight) {
      const f = flight;
      const u = reduced.matches
        ? 1
        : T.MathUtils.clamp((performance.now() - f.start) / 520, 0, 1);
      const k = u * u * (3 - 2 * u);
      focus.lerpVectors(f.origin, f.target, k);
      angle = f.yaw + f.delta * k;
      tilt = T.MathUtils.lerp(f.pitch, f.endPitch, k);
      zoom = T.MathUtils.lerp(f.from, f.to, k);
      position();
      if (u === 1) flight = undefined;
    }
    if (turn) {
      const u = Math.min(1, (performance.now() - turn.start) / 530);
      angle = turn.angle + 180 * u * u * (3 - 2 * u);
      position();
      if (u === 1) turn = undefined;
    }
    if (!manual && !reduced.matches) {
      if (alpha) {
        angle = 24 * Math.sin(elapsed * 0.18) - 8;
        tilt = 49 + 6 * Math.cos(elapsed * 0.26);
      } else {
        const ease = Math.max(0, 1 - elapsed / 1.85) ** 3;
        if (!ease) manual = true;
        angle = overview.angle - 29 * ease;
        tilt = overview.tilt + 15 * ease;
        zoom = overview.zoom + 0.49 * ease;
      }
      position();
    }
    time += (dt * s.speedMultiplier) / 1000;
    const dusk =
      alpha || reduced.matches ? 0 : 0.5 - 0.5 * Math.cos(elapsed * 0.083);
    // Trigger on the animation clock, including at 4x and after a pause.
    // Freeze can interrupt the shot. Never re-trigger a strike on thaw.
    const strikeAt = falling ? 0.36 : 0.41;
    if (
      !alpha &&
      subject &&
      progress >= strikeAt &&
      progress < strikeAt + 0.3
    ) {
      const played = falling ? shattered : struck;
      if (!played.has(subject)) {
        played.add(subject);
        if (falling) SFX.collapseChime();
        else SFX.breachThunder();
      }
    }
    const drama =
      subject && !reduced.matches ? Math.sin(Math.PI * progress) : 0;
    const impact =
      subject && !reduced.matches
        ? Math.max(0, 1 - Math.abs(progress - strikeAt) / 0.16)
        : 0;
    const showers =
      atmosphere?.update(
        s,
        Math.min(0.1, (stamp - lastLight) / 1000),
        reduced.matches,
        land?.userData.roadMaterial
      ) ?? 0;
    lastLight = stamp;
    clouds.material.color
      .setHex(0x92aeb8)
      .lerp(overcast, Math.min(1, 0.48 * showers + 0.6 * dusk + 0.7 * drama));
    sun.color
      .copy(noon)
      .lerp(sunset, dusk * 0.78)
      .lerp(shade, showers * 0.74);
    sun.intensity =
      2.25 - dusk * 1.04 - showers * 0.42 - 0.52 * drama + 0.86 * impact;
    mist.density = 0.006 + dusk * 0.006 + showers * 0.003;
    mist.color.setHex(0x81aabc).lerp(twilight, dusk);
    if (!alpha)
      (scene.background as T.Color)
        .setHex(0x63879a)
        .lerp(twilight, Math.min(1, 0.92 * dusk + 0.8 * drama))
        .lerp(overcast, showers * 0.68);
    lamps = 0;
    for (const [x, y, z] of land?.userData.lamps ?? [])
      shine(
        x,
        y + 0.015,
        z + 0.045,
        0xffb344,
        1.5 + 2 * dusk + 0.15 * Math.sin(elapsed * 7 + x)
      );
    for (const tower of s.towers) {
      const x = tower.col + 0.5,
        z = tower.row + 0.5;
      shine(x, 0.37, z + 0.5, 0xffc05f, 0.65 + dusk);
      if (tower.attackAnim > 0)
        shine(x, 1.27, z, 0xffdc83, 1.7 * tower.attackAnim);
    }
    for (const sign of [-1, 1]) {
      shine(0.4, 0.88, s.waypoints[0][1] + 0.5 + sign * 0.56, 0xff4c28, 1.6);
      shine(
        17.6,
        0.88,
        s.waypoints[s.waypoints.length - 1][1] + 0.5 + sign * 0.56,
        0x64edff,
        1.6
      );
    }
    const villageLevel = watch(s)?.level ?? 0;
    land?.userData.restore(villageLevel);
    if (villageLevel >= 1) shine(-4.68, -0.02, 12.26, 0xffb450, 2);
    if (villageLevel >= 2) shine(-2.92, -0.02, 12.26, 0xffb450, 2);
    if (villageLevel >= 3) shine(-3.8, 2.64, 11.6, 0xffcf5e, 3);
    kingdom.update(s);
    units.update(s, time);
    towers.update(s, time, preview);
    sparks.count = 0;
    court.update(s, time, reduced.matches, spark, shine);
    shock.visible = portal.visible = false;
    if (leader && arrivalProgress < 1 && !reduced.matches) {
      const [cx, cz] = s.waypoints[0];
      const x = cx + 0.2,
        z = cz + 0.5;
      const accent = bossInfo(leader.type)?.accent ?? "#ff903f";
      const fade = Math.sin(Math.PI * arrivalProgress) ** 0.5;
      const r = fade * 1.46;
      portal.visible = true;
      portal.material.color.set(accent);
      portal.rotation.set(0, Math.PI / 2, 0);
      portal.position.set(x, 0.88, z);
      portal.scale.setScalar(r);
      portal.material.opacity = 0.84 * fade;
      shine(x, 0.95, z, portal.material.color.getHex(), 3 * fade);
      for (let i = 0; i < 46; i++) {
        const theta = i * 2.4 + arrivalProgress * 3;
        const radius =
          r * (1 + 0.09 * Math.sin(theta * 6 + arrivalProgress * 5));
        spark(
          (x + 0.48 * ((i * 0.34 + arrivalProgress) % 1)) * C,
          (z + radius * Math.cos(theta)) * C,
          0.88 + radius * Math.sin(theta),
          fade * (i % 4 === 0 ? 0.078 : 0.034),
          i % 3 === 0 ? "#ffe498" : accent
        );
      }
    }
    wardRing.visible = false;
    if (s.ward && s.ward.left > 0) {
      const { x, y, triggered, left } = s.ward;
      wardRing.visible = true;
      wardRing.position.set(x / C, 0.093, y / C);
      wardRing.material.color.setHex(triggered ? 0xffffff : 0x63faff);
      for (let i = 0; i < 18; i++) {
        const theta = (i * Math.PI) / 9;
        const rise =
          triggered && !reduced.matches
            ? ((time * 1.5 + i * 0.37) % 1) * 0.7
            : 0;
        spark(
          x + Math.cos(theta) * C * 1.35,
          y + Math.sin(theta) * C * 1.35,
          0.13 + rise,
          0.055,
          "#92faff"
        );
      }
      wardRing.material.opacity = Math.min(0.88, left / 900);
    }
    targetRing.visible =
      heroRing.visible =
      bossRing.visible =
      spellRing.visible =
        false;
    for (const a of s.abilities) {
      const u = (a.cooldown - a.currentCooldown) / 1050;
      if (u < 0 || u >= 1 || a.type === "lightningStorm" || reduced.matches)
        continue;
      const frost = a.type === "freezeWave";
      const tint = frost ? "#85faff" : "#ffda53";
      const r = 0.5 + 12 * u;
      spellRing.visible = true;
      spellRing.material.color.set(tint);
      spellRing.material.opacity = 0.78 * (1 - u * u);
      spellRing.position.set(9, 0.072, 6);
      spellRing.scale.setScalar(r);
      for (let i = 0; i < 100; i++) {
        const theta = (Math.PI * 2 * i) / 100;
        const x = 9 + Math.cos(theta) * r,
          z = 6 + Math.sin(theta) * r;
        if (x < 0 || z < 0 || x > 18 || z > 12) continue;
        spark(
          x * C,
          z * C,
          0.14 + 0.35 * Math.abs(Math.sin(theta * 8)),
          0.095 * (1 - u),
          tint
        );
      }
    }
    for (const p of s.projectiles) {
      const from = s.towers.find(t => t.id === p.towerId);
      const target = s.enemies.find(e => e.id === p.targetId);
      const dx = (target?.x ?? p.targetX) - p.x,
        dy = (target?.y ?? p.targetY) - p.y;
      const distance = Math.hypot(dx, dy) || 1;
      const f =
        distance /
        (distance + (from ? Math.hypot(from.x - p.x, from.y - p.y) : 60));
      const h =
        f * 1.05 +
        (1 - f) * (target?.isFlying ? 1 : 0.38) +
        Math.sin(f * Math.PI) * (p.type === "boulder" ? 1.5 : 0.32);
      spark(p.x, p.y, h, p.size / 68, "#fffbd5");
      shine(p.x / C, h + 0.04, p.y / C, 0xffbc50, 1.7);
      for (let i = 1; i <= 5; i++)
        spark(
          p.x - ((i * dx) / distance) * 3,
          p.y - ((i * dy) / distance) * 3,
          h,
          (p.size / 70) * (1 - i / 6),
          p.color
        );
    }
    for (const p of s.particles)
      spark(
        p.x,
        p.y,
        0.18 + 0.6 * (1 - p.opacity),
        (p.size / 75) * p.opacity,
        p.color
      );
    // Motes above charged tiles remain visible when a turret occupies the socket.
    for (const a of s.alliedUnits) {
      if (a.alive && a.towerId === "royal-guard") {
        heroRing.visible = true;
        heroRing.position.set(a.x / C, 0.077, a.y / C);
        heroRing.material.color.setHex(s.heroShieldMs ? 0x7cfaff : 0xffde56);
        if (s.heroShieldMs) {
          shine(a.x / C, 0.51, a.y / C, 0x71e5ff, 1.35);
          for (let j = 0; j < 30; j++) {
            const h = j / 30;
            const theta = j * 2.4 + (reduced.matches ? 0 : elapsed * 2.5);
            const r = C * 0.59 * Math.sqrt(1 - h * h);
            spark(
              a.x + Math.cos(theta) * r,
              a.y + Math.sin(theta) * r,
              0.06 + h * 1.15,
              0.047,
              j % 3 ? "#82efff" : "#f3fffe"
            );
          }
        }
        for (let i = 0; i < 4; i++) {
          const theta = (i * Math.PI) / 2 + (reduced.matches ? 0 : time * 0.92);
          spark(
            a.x + C * 0.47 * Math.cos(theta),
            a.y + C * 0.47 * Math.sin(theta),
            0.105,
            0.079,
            "#fff4aa"
          );
        }
      }
      const u = (a.attackCooldown - a.attackTimer) / 205;
      if (u < 0 || u > 1 || !a.targetId) continue;
      const target = s.enemies.find(e => e.id === a.targetId);
      if (!target) continue;
      for (let i = 0; i < 6; i++) {
        const theta = i * 2.4;
        spark(
          target.x + Math.cos(theta) * u * C * 0.27,
          target.y + Math.sin(theta) * u * C * 0.27,
          0.24 + Math.sin(u * 2.8) * 0.19,
          0.043 * (1 - u),
          "#ffe589"
        );
      }
    }
    if (s.pulse && s.pulse.left > 0) {
      const {x, y, left} = s.pulse;
      const radius = C * 3 * Math.min(1, (4500 - left) / 220);
      for (let i = 0; i < 48; i++) {
        const a = time + i * Math.PI / 24;
        spark(x + Math.cos(a)*radius, y + Math.sin(a)*radius,
          0.12 + Math.sin(a*6)*0.06, 0.052*Math.min(1,left/400), "#aeffff");
      }
    }
    for (const cell of s.powerSpots) {
      const [col, row] = cell.split(",").map(Number);
      const busy = s.towerCells.has(cell);
      if (!busy && s.waveInProgress && s.pulse) continue;
      for (let i = 0; i < 5; i++) {
        const a = time * 1.7 + (i * 2 * Math.PI) / 5;
        spark(
          (col + 0.5 + Math.cos(a) * 0.42) * C,
          (row + 0.5 + Math.sin(a) * 0.42) * C,
          (busy ? 0.36 : 0.14) + Math.sin(3 * a) * 0.09,
          0.037,
          "#aeffff"
        );
      }
    }
    for (const e of s.enemies) {
      if (e.dying && !reduced.matches) {
        const u = 1 - e.dyingTimer / 300;
        const size = e.isBoss ? 2.25 : 1;
        if (e.isBoss) {
          const accent = bossInfo(e.type)?.accent ?? e.color;
          shock.visible = true;
          shock.material.color.set(accent);
          shock.position.set(e.x / C, 0.097, e.y / C);
          shock.scale.setScalar(0.28 + 2.18 * (1 - (1 - u) ** 3));
          shock.material.opacity = 0.91 * (1 - u);
          shine(
            e.x / C,
            0.62,
            e.y / C,
            shock.material.color.getHex(),
            4.5 * (1 - u)
          );
          for (let j = 0; j < 42; j++) {
            const v = Math.max(0, (u - 0.006 * j) / (1 - 0.006 * j));
            const distance = C * (0.15 + v * (1.15 + 0.23 * (j % 6)));
            const theta = j * 2.39996;
            const h =
              0.09 + (0.74 + 0.28 * (j % 5)) * 4 * v * (1 - v) + 0.4 * (1 - v);
            spark(
              e.x + Math.cos(theta) * distance,
              e.y + Math.sin(theta) * distance,
              h,
              0.124 * (1 - v),
              j % 2 ? accent : "#fff3ae"
            );
          }
        }
        for (let i = 0; i < (e.isBoss ? 40 : 9); i++) {
          const r = C * size * u * (0.34 + 0.12 * (i % 4));
          spark(
            e.x + r * Math.cos(i * 2.4),
            e.y + r * Math.sin(i * 2.4),
            (e.isFlying ? 0.85 : 0.13) + size * (1 - u) * (0.3 + u * (i % 4)),
            0.11 * size * (1 - u),
            i % 3 === 0 ? "#ffe194" : e.color
          );
        }
      }
      if (!e.alive || e.dying) continue;
      if (e.id === s.priorityId) {
        targetRing.visible = true;
        targetRing.material.color.setHex(0xffca38);
        targetRing.position.set(e.x / C, 0.095, e.y / C);
        targetRing.scale.setScalar(e.isBoss ? 1.65 : 1);
      }
      if (e.isBoss) {
        const cast = s.siegeCast?.id === e.id ? s.siegeCast : null;
        if (cast || (s.exposedId === e.id && s.exposedMs > 0)) {
          const tint = cast ? 0xff4423 : 0x62ffee;
          const r =
            Math.max(0.78, (e.size / C) * 1.28) +
            (cast ? cast.left / cast.total : 0.12);
          bossRing.visible = true;
          bossRing.material.color.setHex(tint);
          bossRing.position.set(e.x / C, 0.083, e.y / C);
          bossRing.scale.setScalar(r);
          shine(e.x / C, 0.63, e.y / C, tint, 2.2);
          for (let i = 0; i < 12; i++) {
            const theta = (i * Math.PI) / 6;
            const h = reduced.matches ? 0.3 : (time * 1.5 + i / 3) % 1;
            spark(
              e.x + C * r * Math.sin(theta),
              e.y + C * r * Math.cos(theta),
              0.13 + (cast ? 1 - h : h),
              0.067,
              cast ? "#ff772b" : "#b4ffff"
            );
          }
        }
        const info = bossInfo(e.type);
        const phase = bossPhase(e);
        const powered =
          phase === "Core rupture" ||
          phase === "Prismatic guard" ||
          phase === "Hunting rush" ||
          phase === "Ghost stride";
        const n = powered ? 32 : 14;
        for (let i = 0; i < n; i++) {
          const a =
            (e.bossTime ?? 0) * 0.001 * (powered ? 3 : 0.7) +
            (i * 2 * Math.PI) / n;
          const radius = e.size * 0.95;
          spark(
            e.x + radius * Math.sin(a),
            e.y + radius * Math.cos(a),
            0.09 + (powered ? 0.14 * (1 + Math.cos(4 * a)) : 0),
            powered ? 0.063 : 0.038,
            e.frozen ? "#87efff" : (info?.accent ?? e.color)
          );
        }
      }
      if (e.frozen || e.burnTimer > 0 || e.poisonTimer > 0) {
        const tint = e.frozen
          ? "#aef5ff"
          : e.burnTimer > 0
            ? "#ff972e"
            : "#93f449";
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3 + time * 2;
          spark(
            e.x + Math.sin(a) * 18,
            e.y + Math.cos(a) * 18,
            (e.isFlying ? 0.75 : 0) + 0.12 + ((time + i / 6) % 1) * 0.65,
            0.055,
            tint
          );
        }
      }
    }
    const selected = s.towers.find(t => t.id === s.selectedTowerId);
    const target = preview ?? selected;
    const range =
      preview && s.selectedTowerType
        ? TOWER_DEFINITIONS[s.selectedTowerType].range
        : selected
          ? selected.range * (1 + selected.powerBonus * 0.15)
          : 0;
    for (const circle of [radius, halo, foot]) {
      circle.visible = !!target;
      if (!target) continue;
      circle.position.set(target.col + 0.5, 0.052, target.row + 0.5);
      circle.scale.setScalar(circle === foot ? 1 : range);
      circle.material.color.set(
        preview ? (preview.valid ? 0xbaff96 : 0xff9369) : 0xffda71
      );
    }
    const storm = s.abilities.find(a => a.type === "lightningStorm");
    const age = storm ? storm.cooldown - storm.currentCooldown : Infinity;
    flash.intensity = 0;
    bolts.count = 0;
    // Forked strike and lifting cinders share the spell and scenery pools.
    if (subject && drama > 0) {
      const x = subject.x / C,
        z = subject.y / C;
      if (impact > 0) {
        flash.position.set(x, 2.6, z);
        flash.intensity = impact * 28;
        for (let b = -1; b <= 1; b++) {
          fromBolt.set(x, 0.54, z);
          for (let j = 1; j <= 12; j++) {
            const a = j * 16.8 + b * 7 + Math.floor(progress * 12);
            toBolt.set(
              x + b * j * 0.21 + 0.31 * Math.sin(a),
              0.54 + j * 0.53,
              z + 0.28 * Math.cos(a) - j * 0.09
            );
            axis.subVectors(toBolt, fromBolt);
            const width = impact * (b === 0 ? 0.054 : 0.028);
            segment.position.lerpVectors(fromBolt, toBolt, 0.5);
            segment.scale.set(width, axis.length() + width, width);
            segment.quaternion.setFromUnitVectors(up, axis.normalize());
            segment.updateMatrix();
            bolts.setMatrixAt(bolts.count++, segment.matrix);
            fromBolt.copy(toBolt);
          }
        }
        bolts.instanceMatrix.needsUpdate = true;
      }
      if (!falling && progress > 0.37) {
        const u = (progress - 0.37) / 0.63;
        shock.visible = true;
        shock.material.color.setHex(0xbcddff);
        shock.position.set(x, 0.085, z);
        shock.scale.setScalar(0.36 + 3.35 * Math.sqrt(u));
        shock.material.opacity = 0.72 * (1 - u) ** 2;
      }
      if (falling) {
        for (let i = 0; i < 60; i++) {
          const u = (progress + i * 0.017) % 1,
            a = i * 2.4 + u * 2;
          const r = (1 - u) * (1.35 + 0.3 * Math.sin(i));
          spark(
            (x + r * Math.cos(a)) * C,
            (z + r * Math.sin(a)) * C,
            0.22 + u * 4,
            0.065 * drama,
            i % 3 ? "#ffb647" : "#fff6dc"
          );
        }
      }
    }
    if (age >= 0 && age < 550) {
      for (const e of s.enemies.slice(0, 12)) {
        flash.position.set(e.x / C, 3, e.y / C);
        if (!reduced.matches) flash.intensity = 48 * (1 - age / 550);
        fromBolt.set(e.x / C, 0.32, e.y / C);
        for (let j = 1; j <= 10; j++) {
          const a = Math.floor(age / 78) * 4 + e.x + j * 17;
          toBolt.set(
            e.x / C + Math.sin(a) * 0.38,
            0.32 + j * 0.61,
            e.y / C + Math.cos(a) * 0.25
          );
          axis.subVectors(toBolt, fromBolt);
          const r = 0.067 * (1 - age / 620);
          segment.position.lerpVectors(fromBolt, toBolt, 0.5);
          segment.scale.set(r, axis.length() + r, r);
          segment.quaternion.setFromUnitVectors(up, axis.normalize());
          segment.updateMatrix();
          bolts.setMatrixAt(bolts.count++, segment.matrix);
          fromBolt.copy(toBolt);
          spark(toBolt.x * C, toBolt.z * C, toBolt.y, r * 1.6, "#91edff");
        }
      }
      bolts.instanceMatrix.needsUpdate = true;
    }
    for (const t of s.towers) {
      const boosted = s.boost?.id === t.id && s.boost.left > 0;
      if (boosted || s.fireMs > 0) {
        const tint = boosted ? "#ffe775" : "#ff5722";
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI) / 6 + (reduced.matches ? 0 : time * 2);
          const rise = reduced.matches ? 0.2 : (time + i * 0.19) % 1;
          spark(
            t.x + Math.cos(a) * C * 0.56,
            t.y + Math.sin(a) * C * 0.56,
            0.16 + rise * 1.35,
            0.064,
            tint
          );
        }
      }
      if (!t.attackAnim) continue;
      const u = 1 - t.attackAnim;
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        spark(
          t.x + C * u * 0.54 * Math.cos(a),
          t.y + C * u * 0.54 * Math.sin(a),
          1 + u * 0.62 + 0.1 * Math.sin(i),
          0.06 * (1 - u),
          "#ffdf86"
        );
      }
    }
    sparks.instanceMatrix.needsUpdate = true;
    if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
    wideCamera.copy(camera);
    // Keep the pick ray steady. A pointer-down stops the tremor immediately.
    if (
      impact &&
      stamp - lastInput > 700 &&
      !s.command &&
      !s.selectedTowerType &&
      !s.selectedTowerId
    ) {
      wideCamera.translateX(0.028 * impact * Math.sin(stamp * 0.059));
      wideCamera.translateY(0.044 * impact * Math.cos(stamp * 0.081));
    }
    wideCamera.aspect = (camera.aspect * expandX) / expandY;
    wideCamera.zoom = camera.zoom / expandY;
    wideCamera.updateProjectionMatrix();
    if (!reduced.matches) {
      clouds.position.x = 6 * Math.sin(elapsed * 0.085) + drama * 0.85;
      clouds.position.z = 2.2 * Math.cos(elapsed * 0.095) - drama * 0.32;
      clouds.scale.y = 1 + 0.08 * Math.sin(elapsed * 0.17);
    }
    glowGeometry.setDrawRange(0, lamps);
    centers.needsUpdate = hues.needsUpdate = true;
    glow.material.uniforms.pixels.value =
      canvas.height * wideCamera.projectionMatrix.elements[5] * 0.47;
    // Reserve GPU time for overlapping rigs before the next FPS sample.
    const crowded =
      !alpha &&
      (s.enemies.length >= 16 ||
        s.enemies.reduce((n, e) => n + Number(e.isBoss), 0) >= 2);
    renderer.shadowMap.needsUpdate =
      shadowFrame++ % (crowded ? 6 : resolution < 0.9 ? 4 : 2) === 0;
    const now = performance.now();
    if (!lastSample || now - previousFrame > 1000) {
      durations.length = 0;
      lastSample = now;
      frames = -1;
    }
    if (diagnostics && previousFrame && now !== lastSample)
      durations.push(now - previousFrame);
    previousFrame = now;
    frames++;
    if (!alpha && now - lastSample >= 1500) {
      const fps = (frames * 1000) / (now - lastSample);
      if (diagnostics) {
        durations.sort((a, b) => a - b);
        const p95 = durations[Math.floor(durations.length * 0.95)] || 0;
        diagnostics.textContent = [
          fps.toFixed(1) + " fps",
          "p95 " + p95.toFixed(1) + " ms",
          canvas.width + "×" + canvas.height,
          renderer.info.render.calls + " draws",
          Math.round(renderer.info.render.triangles / 1000) + "k triangles",
          durations.filter(ms => ms > 20).length + "/" + durations.length + " frames over 20ms",
          gpuName,
        ].join(" · ");
        durations.length = 0;
      }
      slow = fps < 54 ? slow + 1 : 0;
      fast = fps > 57 && !crowded ? fast + 1 : 0;
      const next =
        slow >= 1
          ? Math.max(0.6, resolution - 0.12)
          : crowded && resolution > 0.68
            ? 0.68
            : fast >= 7
              ? Math.min(1, resolution + 0.06)
              : resolution;
      if (resolution !== next) {
        resolution = next;
        resize();
        fast = slow = 0;
      }
      frames = 0;
      lastSample = now;
    }
    horizon.material.uniforms.time.value = elapsed * 0.055;
    renderer.render(scene, wideCamera);
    ctx.save();
    for (const e of [...s.enemies, ...s.alliedUnits]) {
      if (!e.alive || ("dying" in e && e.dying)) continue;
      const ally = "towerId" in e;
      if (ally && e.hp === e.maxHp) continue;
      const p = project(
        e.x,
        e.y,
        ally ? 0.95 : e.isBoss ? 1.7 : e.isFlying ? 1.6 : 1
      );
      const w = !ally && e.isBoss ? 64 : 36;
      ctx.fillStyle = "#17232b";
      ctx.fillRect(p.x - w / 2 - 1, p.y - 1, w + 2, 8);
      ctx.fillStyle = ally
        ? "#69cdff"
        : e.frozen
          ? "#9beeff"
          : e.hp / e.maxHp > 0.45
            ? "#adf368"
            : "#ff6940";
      ctx.fillRect(p.x - w / 2, p.y, w * Math.max(0, e.hp / e.maxHp), 5.5);
    }
    ctx.textAlign = "center";
    ctx.strokeStyle = "#201824";
    ctx.lineWidth = 3;
    for (const t of s.floatingTexts) {
      const p = project(t.x, t.y, 0.8);
      ctx.font = "bold " + Math.round(15 * (t.scale || 1)) + "px sans-serif";
      ctx.globalAlpha = t.opacity;
      ctx.fillStyle = t.color;
      ctx.strokeText(t.text, p.x, p.y);
      ctx.fillText(t.text, p.x, p.y);
    }
    ctx.restore();
    drawWaveAnnouncement(ctx, s);
  }
  return {
    render,
    // Upload terrain, shaders and the first shadow map before starting the clock.
    prepare(s: State, ctx: CanvasRenderingContext2D, ready: () => void) {
      const began = performance.now();
      render(s, 0, ctx);
      const sync = gl!.fenceSync(gl!.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl!.flush();
      let id = 0;
      const tick = () => {
        if (
          sync &&
          performance.now() - began < 3000 &&
          gl!.clientWaitSync(sync, 0, 0) === gl!.TIMEOUT_EXPIRED
        ) {
          id = requestAnimationFrame(tick);
          return;
        }
        if (sync) gl!.deleteSync(sync);
        id = 0;
        start = performance.now();
        if (diagnostics)
          diagnostics.textContent =
            "Scene preparation " +
            Math.round(start - began) +
            " ms · Measuring frames…";
        lastSample = previousFrame = 0;
        ready();
      };
      id = requestAnimationFrame(tick);
      return () => {
        if (id) {
          cancelAnimationFrame(id);
          if (sync) gl!.deleteSync(sync);
        }
      };
    },
    project,
    pick,
    gesture,
    takeControl,
    flip,
    zone,
    focusBoss(s: State, id: string) {
      if (tracking === id) {
        reset();
        return;
      }
      const boss = s.enemies.find(e => e.id === id && e.alive && !e.dying);
      if (boss) travel(boss.x / C, boss.y / C, angle, 61, 2.65, id);
    },
    landmark,

    reset,
    dispose() {
      for (const circle of [
        foot,
        halo,
        radius,
        wardRing,
        targetRing,
        shock,
        portal,
        heroRing,
        bossRing,
        spellRing,
      ]) {
        circle.geometry.dispose();
        circle.material.dispose();
      }
      glowGeometry.dispose();
      glow.material.dispose();
      bolts.geometry.dispose();
      bolts.material.dispose();
      bolts.dispose();
      horizon.geometry.dispose();
      horizon.material.dispose();
      clouds.geometry.dispose();
      mistMap.dispose();
      clouds.material.dispose();
      clouds.dispose();
      kingdom.dispose();
      units.dispose();
      towers.dispose();
      if (land) release(land);
      sparks.geometry.dispose();
      sparks.material.dispose();
      sparks.dispose();
      sun.shadow.dispose();
      atmosphere?.dispose();
      diagnostics?.remove();
      portrait.removeEventListener?.("change", orient);
      observer.disconnect();
      renderer.dispose();
    },
  };
}
