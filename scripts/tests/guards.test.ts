import { expect, it, vi } from "vitest";
import { GameEngine } from "../../client/src/game/engine";
import {
  blocked,
  createGuard,
  order,
  updateGuards,
} from "../../client/src/game/guards";

vi.mock("../../client/src/game/audio", () => ({
  SFX: new Proxy({}, { get: () => () => {} }),
}));

function encounter() {
  const state = GameEngine.previewBoss("bossTitan");
  Object.assign(state, {
    rallies: {},
    guardReturnMs: 0,
    unlockedRank: 2,
    alliedUnits: [],
  });
  createGuard(state);
  const guard = state.alliedUnits[0];
  const enemy = state.enemies[0];
  Object.assign(enemy, {
    x: guard.x - 30,
    y: guard.y,
    isBoss: false,
    isFlying: false,
    damage: 4,
  });
  return { state, guard, enemy };
}

it("holds one grounded enemy until recalled and preserves the hit attribution", () => {
  const { state, guard, enemy } = encounter();
  const hit = vi.fn();
  updateGuards(state, 40, hit);
  expect(hit).toHaveBeenCalledWith(enemy, 38, guard);
  expect(blocked(state, enemy)).toBe(true);
  for (const flag of ["isFlying", "isBoss", "isTunneling"] as const) {
    enemy[flag] = true;
    expect(blocked(state, enemy)).toBe(false);
    enemy[flag] = false;
  }
  expect(order(state, guard.towerId, -1, 200)).toBe(false);
  expect(order(state, guard.towerId, 300, 200)).toBe(true);
  expect(blocked(state, enemy)).toBe(false);
  const x = guard.x;
  updateGuards(state, 40, hit);
  expect(guard.x).toBeLessThan(x);
});

it("freezing suspends counterattacks and a fallen captain returns to his rally", () => {
  const { state, guard, enemy } = encounter();
  order(state, guard.towerId, guard.x, guard.y);
  guard.hp = 1;
  enemy.frozen = true;
  const hit = vi.fn();
  updateGuards(state, 800, hit);
  expect(guard.alive).toBe(true);
  enemy.frozen = false;
  updateGuards(state, 600, hit);
  expect(guard.alive).toBe(false);
  expect(blocked(state, enemy)).toBe(false);
  state.alliedUnits = [];
  state.enemies = [];
  updateGuards(state, 14999, hit);
  expect(state.alliedUnits).toHaveLength(0);
  updateGuards(state, 1, hit);
  expect(state.alliedUnits).toHaveLength(1);
  expect(state.alliedUnits[0].rally).toEqual({ x: guard.x, y: guard.y });
});

it("validates barracks range and reserves separate posts for reinforcements", () => {
  const engine = new GameEngine(() => {});
  engine.getState().gameState = "playing";
  expect(engine.placeTower(1, 4, "infantry")).toBe(true);
  const state = engine.getState();
  state.rallies = {};
  const tower = state.towers[0];
  expect(order(state, tower.id, 900, 300)).toBe(false);
  expect(order(state, tower.id, 90, 330)).toBe(true);
  const { guard } = encounter();
  const soldier = {
    ...guard,
    type: "soldier" as const,
    id: "first",
    towerId: tower.id,
  };
  state.alliedUnits.push(soldier);
  updateGuards(state, 40, vi.fn());
  expect([soldier.patrolX, soldier.patrolY]).toEqual([90, 330]);
  const second = { ...soldier, id: "second", rally: undefined };
  state.alliedUnits.push(second);
  updateGuards(state, 40, vi.fn());
  expect(Math.hypot(second.patrolX - 90, second.patrolY - 330)).toBeCloseTo(24);
});
