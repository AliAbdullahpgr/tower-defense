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

const milestones = [0, 20, 60, 120, 200];

export function heroProgress(s: GameEngineState) {
  const kills = s.stats.enemiesKilled;
  const level = milestones.filter(n => kills >= n).length;
  const bonus = level - 1;
  return {
    level,
    kills,
    next: milestones[level],
    hp: 240 + s.unlockedRank * 20 + bonus * 10,
    damage: (s.ranger ? 19 : 32) + s.unlockedRank * 3 + bonus * 2,
    shieldSeconds: 3 + bonus * 0.5,
    arrows: 3 + Math.floor(bonus / 2),
    volleyDamage: 28 + bonus * 6,
  };
}

export function createGuard(s: GameEngineState): void {
  if (s.alliedUnits.some(u => u.id === "captain" && u.alive)) return;
  const [endX, endY] = s.waypoints[s.waypoints.length - 1];
  const [fromX, fromY] = s.waypoints[s.waypoints.length - 2];
  const x = (endX + 0.5 + Math.sign(fromX - endX) * 1.5) * CELL_SIZE;
  const y = (endY + 0.5 + Math.sign(fromY - endY) * 1.5) * CELL_SIZE;
  const { hp, damage } = heroProgress(s);
  s.guardReturnMs = 0;
  s.alliedUnits.push({
    id: "captain",
    towerId: GUARD,
    type: s.ranger ? "archer" : "hero",
    x,
    y,
    hp,
    maxHp: hp,
    damage,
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

type GuardHit = (enemy: Enemy, damage: number, unit: AlliedUnit) => void;

function announce(s: GameEngineState, unit: AlliedUnit, text: string) {
  s.floatingTexts.push({
    id: nanoid(),
    x: unit.x,
    y: unit.y - 40,
    text,
    color: "#ffe88a",
    opacity: 1,
    vy: -32,
    life: 1400,
  });
}

function inVolleyRange(unit: AlliedUnit, enemy: Enemy) {
  return (
    active(enemy) && distance(unit, enemy) <= unit.range + unit.patrolRadius
  );
}

export function heroReady(s: GameEngineState, unit?: AlliedUnit) {
  return (
    !!unit?.alive &&
    !s.trial &&
    s.gameState === "playing" &&
    !s.rewards.length &&
    s.waveInProgress &&
    s.heroSkillWave !== s.stats.wave &&
    (s.ranger ? s.enemies.some(e => inVolleyRange(unit, e)) : !s.heroShieldMs)
  );
}

export function useHeroSkill(s: GameEngineState, hit: GuardHit): boolean {
  const hero = s.alliedUnits.find(u => u.id === "captain" && u.alive);
  if (!hero || !heroReady(s, hero)) return false;
  s.heroSkillWave = s.stats.wave;
  const skill = heroProgress(s);
  if (s.ranger) {
    const priority = (e: Enemy) =>
      e.id === s.priorityId ? 2 : Number(e.isFlying);
    const targets = s.enemies
      .filter(e => inVolleyRange(hero, e))
      .sort(
        (a, b) =>
          priority(b) - priority(a) || distance(hero, a) - distance(hero, b)
      )
      .slice(0, skill.arrows);
    for (const target of targets) hit(target, skill.volleyDamage, hero);
    announce(s, hero, "Volley ×" + targets.length);
  } else {
    s.heroShieldMs = skill.shieldSeconds * 1000;
    announce(s, hero, "Shield · " + skill.shieldSeconds + "s");
  }
  SFX.abilityActivate();
  return true;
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
  hit: GuardHit
): void {
  if (s.heroShieldMs) s.heroShieldMs = Math.max(0, s.heroShieldMs - dt);
  if (s.guardReturnMs > 0) {
    s.guardReturnMs = Math.max(0, s.guardReturnMs - dt);
    if (!s.guardReturnMs) createGuard(s);
  }
  const engaged = new Set<string>();
  for (const u of s.alliedUnits) {
    if (!u.alive) continue;
    if (u.id === "captain") {
      const { hp, damage, level } = heroProgress(s);
      if (hp > u.maxHp) {
        u.hp += hp - u.maxHp;
        u.maxHp = hp;
        u.damage = damage;
        announce(s, u, (s.ranger ? "Ranger" : "Captain") + " · Lv " + level);
      }
    }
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
    if (u.id === "captain" && s.heroShieldMs) continue;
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
