import { expect, it, vi } from "vitest";
import { GameEngine } from "../../client/src/game/engine";
import {
  createGuard,
  heroProgress,
  updateGuards,
  useHeroSkill,
} from "../../client/src/game/guards";

vi.mock("../../client/src/game/audio", () => ({
  SFX: new Proxy({}, { get: () => () => {} }),
}));

function battle(ranger = false) {
  const s = GameEngine.previewBoss("bossTitan");
  s.ranger = ranger;
  s.gameState = "playing";
  s.waveInProgress = true;
  createGuard(s);
  const guard = s.alliedUnits[0];
  const enemy = s.enemies[0];
  Object.assign(enemy, {
    x: guard.x - 20,
    y: guard.y,
    damage: 4,
    isBoss: false,
  });
  return { s, guard, enemy };
}

it("levels the commander from team kills, preserves missing HP and restores the level on return", () => {
  const { s, guard } = battle();
  guard.hp -= 60;
  s.stats.enemiesKilled = 20;
  updateGuards(s, 16, vi.fn());
  expect(guard.maxHp).toBe(250);
  expect(guard.hp).toBe(190);
  expect(guard.damage).toBe(34);
  s.stats.enemiesKilled = 999;
  guard.alive = false;
  createGuard(s);
  expect(heroProgress(s).level).toBe(5);
  expect(s.alliedUnits[1].damage).toBe(40);
});

it("blocks counters only while shielded and refreshes once per wave", () => {
  const { s, guard } = battle();
  const hit = vi.fn();
  expect(useHeroSkill(s, hit)).toBe(true);
  updateGuards(s, 600, hit);
  expect(guard.hp).toBe(guard.maxHp);
  updateGuards(s, 2400, hit);
  expect(guard.hp).toBeLessThan(guard.maxHp);
  expect(useHeroSkill(s, hit)).toBe(false);
  s.stats.wave++;
  expect(useHeroSkill(s, hit)).toBe(true);
});

it("saves volley without targets and prioritizes a marked enemy then flyers", () => {
  const { s, guard, enemy } = battle(true);
  const hit = vi.fn();
  s.enemies = [
    { ...enemy, x: guard.x - 500 },
    { ...enemy, isTunneling: true },
  ];
  expect(useHeroSkill(s, hit)).toBe(false);
  s.priorityId = "marked";
  s.enemies.push(
    enemy,
    { ...enemy, id: "other", x: guard.x - 30 },
    { ...enemy, id: "air", isFlying: true, x: guard.x - 40 },
    { ...enemy, id: "marked", x: guard.x - 50 }
  );
  expect(useHeroSkill(s, hit)).toBe(true);
  expect(hit.mock.calls.map(([e]) => e.id)).toEqual([
    "marked",
    "air",
    enemy.id,
  ]);
  expect(hit).toHaveBeenCalledWith(enemy, 28, guard);
  expect(useHeroSkill(s, hit)).toBe(false);
});

it("rejects trial, paused, fallen and between-wave casts", () => {
  const { s, guard } = battle();
  for (const override of [
    { trial: "bossTitan" as const },
    { gameState: "paused" as const },
    { waveInProgress: false },
    { alliedUnits: [{ ...guard, alive: false }] },
  ]) {
    expect(useHeroSkill({ ...s, ...override }, vi.fn())).toBe(false);
  }
});
