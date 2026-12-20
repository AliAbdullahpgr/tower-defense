import { expect, it, vi } from "vitest";
import { campaignEnding, campaignWave, offeredSortie } from "./campaign";
import { ENEMY_DEFINITIONS, WAVE_CONFIGS } from "./constants";
import { GameEngine } from "./engine";
import { rollRewards } from "./rewards";
import type { WaveConfig } from "./types";

vi.mock("./audio", () => ({ SFX: new Proxy({}, { get: () => () => {} }) }));

function draft(wave: number, pending = 1) {
  const engine = new GameEngine(() => {});
  const s = engine.getState();
  s.gameState = "playing";
  s.stats.wave = wave - 1;
  s.pendingWaves = pending;
  s.rewards = rollRewards(s);
  return { engine, s };
}

function bounty(wave: WaveConfig) {
  return wave.enemies.reduce(
    (sum, g) => sum + ENEMY_DEFINITIONS[g.type].reward * g.count,
    0
  );
}

it.each([10, 14, 18, 22])(
  "wave %i uses the selected formation in preview and battle",
  wave => {
    const { engine, s } = draft(wave);
    const standard = WAVE_CONFIGS[wave - 1];
    const alternate = campaignWave(s, wave, true);
    expect(offeredSortie(s)).toBeDefined();
    expect(campaignWave(s, wave)).toBe(standard);
    expect(Math.abs(bounty(alternate) - bounty(standard))).toBeLessThanOrEqual(
      10
    );
    const id = "sortie:" + s.rewards[0].id;
    expect(engine.chooseReward(id)).toBe(true);
    expect(engine.chooseReward(id)).toBe(false);
    expect(s.nextWavePreview).toEqual(
      alternate.enemies.map(({ type, count }) => ({ type, count }))
    );
    expect(campaignEnding(s)).not.toBe(campaignEnding(draft(wave).s));
    engine.startNextWave();
    for (const group of alternate.enemies) {
      expect(s.spawnQueue.filter(g => g.type === group.type)).toHaveLength(
        group.count
      );
    }
    if (standard.bossType)
      expect(s.spawnQueue.at(-1)?.type).toBe(standard.bossType);
    expect(campaignWave(s, wave + 1)).toBe(WAVE_CONFIGS[wave]);
  }
);

it("only offers a sortie on the final draft of a stack", () => {
  const { engine, s } = draft(10, 2);
  expect(engine.chooseReward("sortie:" + s.rewards[0].id)).toBe(false);
  expect(engine.chooseReward(s.rewards[0].id)).toBe(true);
  expect(offeredSortie(s)).toBeDefined();
  expect(engine.chooseReward("sortie:invalid")).toBe(false);
  expect(engine.chooseReward(s.rewards[0].id)).toBe(true);
  expect(s.sorties).toBeUndefined();
  expect(campaignWave(s, 10)).toBe(WAVE_CONFIGS[9]);
});

it("excludes trials and the opening waves", () => {
  for (const wave of [1, 2, 3, 4, 10]) {
    const { engine, s } = draft(wave);
    if (wave === 10) s.trial = "bossTitan";
    expect(offeredSortie(s)).toBeUndefined();
    expect(engine.chooseReward("sortie:" + s.rewards[0].id)).toBe(false);
    expect(campaignWave(s, wave, true)).toBe(WAVE_CONFIGS[wave - 1]);
  }
});
