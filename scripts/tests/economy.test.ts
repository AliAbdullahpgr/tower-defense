import { expect, it } from "vitest";
import {
  bounty,
  clearBonus,
  waveInterest,
} from "../../client/src/game/economy";
import {
  ENEMY_DEFINITIONS,
  WAVE_CONFIGS,
} from "../../client/src/game/constants";

it("keeps full opening bounties and limits returns from hoarding", () => {
  for (const enemy of ["goblin", "leafbug", "skeleton"] as const) {
    const reward = ENEMY_DEFINITIONS[enemy].reward;
    expect(bounty(reward, false)).toBe(reward);
  }
  expect([0, 49, 50, 999, 1000, 25000].map(waveInterest)).toEqual([
    0, 0, 1, 19, 20, 20,
  ]);
  expect(clearBonus(30)).toBe(30);
  expect(bounty(500, true)).toBeGreaterThan(bounty(500, false));
});

it("keeps the late campaign on a finite budget even against expensive enemy groups", () => {
  // Base scheduled waves only. Bonus spawns, spells and optional orders are extra.
  const payouts = WAVE_CONFIGS.slice(13).map(wave =>
    wave.enemies.reduce(
      (gold, group) =>
        gold +
        group.count *
          bounty(
            ENEMY_DEFINITIONS[group.type].reward,
            wave.bossType === group.type
          ),
      clearBonus(wave.reward)
    )
  );
  expect(Math.max(...payouts)).toBeLessThan(1200);
  expect(Math.min(...payouts)).toBeGreaterThan(200);
});
