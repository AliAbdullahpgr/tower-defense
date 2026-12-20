import { afterEach, expect, it, vi } from "vitest";
import { GameEngine } from "../../client/src/game/engine";
import type { EnemyType } from "../../client/src/game/types";

vi.mock("../../client/src/game/audio", () => ({
  SFX: new Proxy({}, { get: () => () => {} }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function encounter(type: EnemyType) {
  let frame!: FrameRequestCallback;
  vi.spyOn(performance, "now").mockReturnValue(0);
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => {
    frame = fn;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  const engine = new GameEngine(() => {});
  engine.startGame("serpentine", "normal");
  engine.startNextWave();
  const state = engine.getState();
  state.spawnQueue = [{ type, delay: 0, timer: 0 }];
  frame(40);
  const enemy = state.enemies[0];
  const storm = state.abilities.find(a => a.type === "lightningStorm")!;
  return { engine, state, enemy, storm };
}

it("Thunder covenant doubles Storm damage against a frozen target", () => {
  const { engine, state, enemy } = encounter("armored");
  state.boons.thunder = 1;
  engine.activateAbility("freezeWave");
  expect(enemy.frozen).toBe(true);
  const start = state.stats.damageDealt;
  engine.activateAbility("lightningStorm");
  expect(state.stats.damageDealt - start).toBe(2 * (80 + state.stats.wave * 6));
});

it("Soul harvest restores cooldown on a frozen kill", () => {
  const { engine, state, enemy, storm } = encounter("goblin");
  state.boons.harvest = 1;
  engine.activateAbility("freezeWave");
  engine.activateAbility("lightningStorm");
  expect(enemy.dying).toBe(true);
  expect(storm.currentCooldown).toBe(storm.cooldown - 900);
});

it("Stormcaller enables a second cast through Gold Rush", () => {
  const { engine, state, storm } = encounter("armored");
  state.boons.tempest = 1;
  engine.activateAbility("lightningStorm");
  expect(storm.currentCooldown).toBeGreaterThan(0);
  engine.activateAbility("goldRush");
  expect(storm.currentCooldown).toBe(0);
  const start = state.stats.damageDealt;
  engine.activateAbility("lightningStorm");
  expect(state.stats.damageDealt).toBeGreaterThan(start);
});
