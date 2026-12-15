import { nanoid } from "nanoid";
import { SFX } from "./audio";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  CELL_SIZE,
  TOWER_DEFINITIONS,
} from "./constants";
import type { GameEngineState } from "./engine";
import type { AlliedUnit, Enemy, Point } from "./types";

const GUARD = "royal-guard";
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function createGuard(s: GameEngineState): void {
  if (s.alliedUnits.some(u => u.id === "captain" && u.alive)) return;
  const [endX, endY] = s.waypoints[s.waypoints.length - 1];
  const [fromX, fromY] = s.waypoints[s.waypoints.length - 2];
  const x = (endX + 0.5 + Math.sign(fromX - endX) * 1.5) * CELL_SIZE;
  const y = (endY + 0.5 + Math.sign(fromY - endY) * 1.5) * CELL_SIZE;
  const rank = s.unlockedRank;
  const hp = 240 + rank * 20;
  s.guardReturnMs = 0;
  s.alliedUnits.push({
    id: "captain",
    towerId: GUARD,
    type: s.ranger ? "archer" : "hero",
    x,
    y,
    hp,
    maxHp: hp,
    damage: (s.ranger ? 19 : 32) + rank * 3,
    speed: 3.5,
    range: s.ranger ? CELL_SIZE * 3 : 41,
    attackCooldown: 850,
    attackTimer: 0,
    targetId: null,
    alive: true,
    walkCycle: 0,
    facingLeft: true,
    moveAngle: 180,
    patrolX: x,
    patrolY: y,
    patrolRadius: CELL_SIZE * 1.8,
    returning: false,
  });
}

// Reserve stable slots so surviving troops don't shuffle when a squadmate falls.
function assignPost(s: GameEngineState, u: AlliedUnit, post: Point) {
  let slot = 0;
  do {
    const radius = slot ? 24 : 0;
    u.patrolX = Math.max(
      0,
      Math.min(CANVAS_WIDTH - 1, post.x + radius * Math.cos(slot * 2.4))
    );
    u.patrolY = Math.max(
      0,
      Math.min(CANVAS_HEIGHT - 1, post.y + radius * Math.sin(slot * 2.4))
    );
    slot++;
  } while (
    slot < 12 &&
    s.alliedUnits.some(
      a =>
        a.alive &&
        a.rally === post &&
        Math.hypot(a.patrolX - u.patrolX, a.patrolY - u.patrolY) < 18
    )
  );
  u.rally = post;
  u.marching = true;
  u.targetId = null;
}

export function order(
  s: GameEngineState,
  towerId: string,
  x: number,
  y: number
): boolean {
  if (!(x >= 0 && x < CANVAS_WIDTH && y >= 0 && y < CANVAS_HEIGHT))
    return false;
  if (towerId === "captain") towerId = GUARD;
  const post = { x, y };
  if (towerId === GUARD) {
    if (!s.alliedUnits.some(u => u.id === "captain" && u.alive)) return false;
  } else {
    const tower = s.towers.find(t => t.id === towerId);
    if (!tower?.spawnsUnits || distance(tower, post) > tower.range * CELL_SIZE)
      return false;
  }
  s.rallies[towerId] = post;
  for (const u of s.alliedUnits) {
    if (u.alive && u.towerId === towerId) assignPost(s, u, post);
  }
  return true;
}

function active(e: Enemy) {
  return e.alive && !e.dying && !e.reached && !e.isTunneling;
}

export function blocked(s: GameEngineState, enemy: Enemy): boolean {
  return (
    active(enemy) &&
    !enemy.isFlying &&
    !enemy.isBoss &&
    s.alliedUnits.some(
      u =>
        u.alive &&
        u.type !== "archer" &&
        u.targetId === enemy.id &&
        distance(u, enemy) <= u.range
    )
  );
}

function advance(u: AlliedUnit, to: Point, dt: number) {
  const dx = to.x - u.x,
    dy = to.y - u.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return;
  const fraction = Math.min(1, (u.speed * CELL_SIZE * dt) / (1000 * d));
  u.x += dx * fraction;
  u.y += dy * fraction;
  u.walkCycle = (u.walkCycle + dt / 400) % 1;
  u.facingLeft = dx < 0;
  u.moveAngle = (Math.atan2(dy, dx) * 180) / Math.PI;
}

export function updateGuards(
  s: GameEngineState,
  dt: number,
  hit: (enemy: Enemy, damage: number, unit: AlliedUnit) => void
): void {
  if (s.guardReturnMs > 0) {
    s.guardReturnMs = Math.max(0, s.guardReturnMs - dt);
    if (!s.guardReturnMs) createGuard(s);
  }
  const engaged = new Set<string>();
  for (const u of s.alliedUnits) {
    if (!u.alive) continue;
    const rally = s.rallies[u.towerId];
    if (rally && u.rally !== rally) assignPost(s, u, rally);
    const post = { x: u.patrolX, y: u.patrolY };
    const home = distance(u, post);
    if (home < 5) u.marching = false;
    u.attackTimer = Math.max(0, u.attackTimer - dt);
    const tower = s.towers.find(t => t.id === u.towerId);
    const air =
      (s.ranger && u.id === "captain") ||
      (tower && TOWER_DEFINITIONS[tower.type].isAirCapable);
    let target: Enemy | undefined;
    let best = Infinity;
    if (!u.marching) {
      for (const e of s.enemies) {
        if (
          !active(e) ||
          (e.isFlying && !air) ||
          distance(post, e) > u.patrolRadius + u.range
        )
          continue;
        const d = distance(u, e);
        // Keep a duel in progress, otherwise intercept stragglers before piling on.
        const locked = e.id === u.targetId && d <= u.range;
        const score = locked ? -1 : d + (engaged.has(e.id) ? CELL_SIZE : 0);
        if (score < best) {
          best = score;
          target = e;
        }
      }
    }
    if (u.targetId !== target?.id) u.counterMs = 600;
    u.targetId = target?.id ?? null;
    if (!target) {
      u.returning = home > 1;
      if (u.returning) advance(u, post, dt);
      else if (u.id === "captain") u.hp = Math.min(u.maxHp, u.hp + dt * 0.008);
      continue;
    }
    u.returning = false;
    if (distance(u, target) > u.range) {
      advance(u, target, dt);
      continue;
    }
    u.facingLeft = target.x < u.x;
    u.moveAngle = (Math.atan2(target.y - u.y, target.x - u.x) * 180) / Math.PI;
    if (!u.attackTimer) {
      u.attackTimer = u.attackCooldown;
      if (u.type !== "archer") SFX.clash();
      hit(target, u.damage, u);
    }
    if (
      !active(target) ||
      target.isFlying ||
      u.type === "archer" ||
      engaged.has(target.id)
    )
      continue;
    engaged.add(target.id);
    if (target.frozen) continue;
    u.counterMs = (u.counterMs ?? 600) - dt;
    if (u.counterMs > 0) continue;
    u.counterMs = 1050;
    const damage = Math.min(110, 10 + target.damage * 9);
    u.hp = Math.max(0, u.hp - damage);
    s.floatingTexts.push({
      id: nanoid(),
      x: u.x,
      y: u.y - 24,
      text: "-" + damage,
      color: "#ffc68a",
      opacity: 1,
      vy: -42,
      life: 900,
    });
    if (!u.hp) {
      u.alive = false;
      u.targetId = null;
      if (u.id === "captain") s.guardReturnMs = 15000;
    }
  }
}
