import { bossInfo, bossPhase } from "./bosses";
import { createKingdom } from "./kingdom";
import * as T from "three";
import { terrain3d } from "./terrain3d";
import { makeTowers } from "./towers3d";
import { makeUnits } from "./units3d";
import type { GameEngineState as State } from "./engine";
import {
  CELL_SIZE as C,
  CANVAS_WIDTH as W,
  CANVAS_HEIGHT as H,
} from "./constants";
import { drawWaveAnnouncement, drawBossBar } from "./renderer";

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
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!gl) return null;
  const renderer = new T.WebGLRenderer({
    canvas,
    context: gl,
    antialias: true,
  });
  // Project into logical HUD pixels independently of the GPU drawing buffer.
  let expandX = 1,
    expandY = 1;
  function resize() {
    const w = canvas.clientWidth || W,
      h = canvas.clientHeight || H;
    const ratio = w / h;
    expandX = Math.max(1, ratio / (W / H));
    expandY = Math.max(1, W / H / ratio);
    const density = Math.min(window.devicePixelRatio, 1.5, 1920 / w, 1440 / h);
    renderer.setSize(Math.round(w * density), Math.round(h * density), false);
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  scene.background = new T.Color(0x225765);
  const camera = new T.OrthographicCamera(
    -9.8,
    9.8,
    9.8 / 1.5,
    -9.8 / 1.5,
    0.1,
    100
  );
  const wideCamera = new T.OrthographicCamera();
  const sun = new T.DirectionalLight(0xffefd0, 2.15);
  sun.target.position.set(9, 0, 6);
  sun.position.set(0, 15, 12);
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
  const kingdom = createKingdom();
  scene.add(kingdom.group);
  const units = makeUnits(),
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
    new T.HemisphereLight(0xfffaff, 0xb0a0a2, 1.65),
    units.group,
    towers.group,
    sparks
  );
  let land: T.Group | undefined,
    map = "",
    time = 0,
    angle = 0,
    tilt = 35,
    zoom = 1;
  const point = new T.Vector3(),
    matrix = new T.Matrix4(),
    color = new T.Color();
  const ground = new DOMMatrix();
  const focus = new T.Vector3(9, 0, 6);
  function project(x: number, y: number, h = 0) {
    point.set(x / C, h, y / C).project(camera);
    return { x: ((point.x + 1) * W) / 2, y: ((1 - point.y) * H) / 2 };
  }
  function position() {
    const a = (angle * Math.PI) / 180,
      b = (tilt * Math.PI) / 180;
    camera.position.setFromSphericalCoords(30, b, a).add(focus);
    camera.lookAt(focus);
    camera.zoom =
      zoom /
      Math.max(
        1,
        ((18 * Math.abs(Math.sin(a)) + 12 * Math.abs(Math.cos(a)) + 1) *
          Math.cos(b) +
          2.7 * Math.sin(b)) /
          13.06,
        (18 * Math.abs(Math.cos(a)) + 12 * Math.abs(Math.sin(a)) + 1) / 19.6
      );
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const o = project(0, 0),
      u = project(C, 0),
      v = project(0, C);
    ground.a = (u.x - o.x) / C;
    ground.b = (u.y - o.y) / C;
    ground.c = (v.x - o.x) / C;
    ground.d = (v.y - o.y) / C;
    ground.e = o.x;
    ground.f = o.y;
  }
  position();
  function pick(x: number, y: number) {
    return ground.inverse().transformPoint({ x, y });
  }
  function change(action: string, x = W / 2, y = H / 2) {
    const before = pick(x, y);
    if (action === "reset") {
      angle = 0;
      tilt = 35;
      zoom = 1;
    }
    if (action === "left") angle -= 15;
    if (action === "right") angle += 15;
    if (action === "tilt") tilt = tilt === 35 ? 52 : tilt === 52 ? 12 : 35;
    if (action === "in" || action === "out")
      zoom = T.MathUtils.clamp(
        zoom * (action === "in" ? 1.22 : 1 / 1.22),
        1,
        3
      );
    position();
    const after = pick(x, y);
    if (zoom === 1) focus.set(9, 0, 6);
    else {
      focus.x = T.MathUtils.clamp(
        focus.x + (before.x - after.x) / C,
        9 / zoom,
        18 - 9 / zoom
      );
      focus.z = T.MathUtils.clamp(
        focus.z + (before.y - after.y) / C,
        6 / zoom,
        12 - 6 / zoom
      );
    }
    position();
  }
  function pan(dx: number, dy: number) {
    if (zoom <= 1) return;
    const start = pick(0, 0),
      end = pick(dx, dy);
    focus.x = T.MathUtils.clamp(focus.x + (start.x - end.x) / C, 0, 18);
    focus.z = T.MathUtils.clamp(focus.z + (start.y - end.y) / C, 0, 12);
    position();
  }
  function spark(x: number, y: number, h: number, r: number, tint: string) {
    if (sparks.count >= 2048) return;
    matrix.makeScale(r, r, r).setPosition(x / C, h, y / C);
    sparks.setMatrixAt(sparks.count, matrix);
    sparks.setColorAt(sparks.count++, color.set(tint));
  }
  function render(s: State, dt: number, ctx: CanvasRenderingContext2D) {
    if (map !== s.mapId) {
      if (land) {
        scene.remove(land);
        release(land);
      }
      land = terrain3d(s);
      scene.add(land);
      map = s.mapId;
    }
    time += (dt * s.speedMultiplier) / 1000;
    kingdom.update(s);
    units.update(s, time);
    towers.update(s, time);
    sparks.count = 0;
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
      spark(p.x, p.y, h, p.size / 82, "#fffbd5");
      for (let i = 1; i <= 5; i++)
        spark(
          p.x - ((i * dx) / distance) * 3,
          p.y - ((i * dy) / distance) * 3,
          h,
          (p.size / 85) * (1 - i / 6),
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
    for (const cell of s.powerSpots) {
      const [col, row] = cell.split(",").map(Number);
      const busy = s.towerCells.has(cell);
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
      if (!e.alive || e.dying) continue;
      if (e.isBoss) {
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
    sparks.instanceMatrix.needsUpdate = true;
    if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
    // Keep the playable area's logical 3:2 projection for picking and HUD.
    // Render the extra scenery outside it using the same camera transform.
    wideCamera.copy(camera);
    wideCamera.left *= expandX;
    wideCamera.right *= expandX;
    wideCamera.top *= expandY;
    wideCamera.bottom *= expandY;
    wideCamera.updateProjectionMatrix();
    renderer.render(scene, wideCamera);
    ctx.save();
    ctx.setTransform(ground);
    const selected = s.towers.find(t => t.id === s.selectedTowerId);
    if (selected) {
      ctx.strokeStyle = "#ffe48e";
      ctx.lineWidth = 2;
      ctx.fillStyle = "rgba(255,224,120,.09)";
      for (const radius of [
        0.5,
        selected.range * (1 + selected.powerBonus * 0.15),
      ]) {
        ctx.beginPath();
        ctx.arc(selected.x, selected.y, radius * C, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([7, 5]);
      }
    }
    ctx.restore();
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
      const w = !ally && e.isBoss ? 54 : 28;
      ctx.fillStyle = "#17232b";
      ctx.fillRect(p.x - w / 2 - 1, p.y - 1, w + 2, 6);
      ctx.fillStyle = ally
        ? "#69cdff"
        : e.frozen
          ? "#9beeff"
          : e.hp / e.maxHp > 0.45
            ? "#adf368"
            : "#ff6940";
      ctx.fillRect(p.x - w / 2, p.y, w * Math.max(0, e.hp / e.maxHp), 4);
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
    const storm = s.abilities.find(a => a.type === "lightningStorm");
    if (storm && storm.cooldown - storm.currentCooldown < 550) {
      ctx.save();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#f1fdff";
      ctx.shadowColor = "#5bcaff";
      ctx.shadowBlur = 8;
      ctx.globalAlpha = 1 - (storm.cooldown - storm.currentCooldown) / 550;
      for (const enemy of s.enemies.slice(0, 12)) {
        const p = project(enemy.x, enemy.y, 0.4);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        for (let i = 1; i <= 8; i++)
          ctx.lineTo(
            p.x + 16 * Math.sin(time * 23 + i * 15 + p.x),
            p.y - i * 31
          );
        ctx.stroke();
      }
      ctx.restore();
    }
    if ((!s.trial && s.stats.lives <= 5) || s.goldRushActive) {
      ctx.save();
      const shade = ctx.createRadialGradient(
        W / 2,
        H / 2,
        H * 0.4,
        W / 2,
        H / 2,
        W * 0.56
      );
      shade.addColorStop(0, "transparent");
      shade.addColorStop(
        1,
        !s.trial && s.stats.lives <= 5 ? "#fd40287a" : "#ffbe2070"
      );
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    drawWaveAnnouncement(ctx, s);
    drawBossBar(ctx, s);
  }
  return {
    render,
    project,
    pick,
    change,
    ground,
    pan,
    dispose() {
      kingdom.dispose();
      units.dispose();
      towers.dispose();
      if (land) release(land);
      sparks.geometry.dispose();
      sparks.material.dispose();
      sparks.dispose();
      sun.shadow.dispose();
      observer.disconnect();
      renderer.dispose();
    },
  };
}
