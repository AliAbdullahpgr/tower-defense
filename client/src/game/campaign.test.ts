import { settleCharter } from "./campaign";
import { enlist, watchIncome, rebuild } from "./watch";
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

it.each([2, 5, 10, 14, 18, 22])(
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
  for (const wave of [1, 3, 4, 10]) {
    const { engine, s } = draft(wave);
    if (wave === 10) s.trial = "bossTitan";
    expect(offeredSortie(s)).toBeUndefined();
    expect(engine.chooseReward("sortie:" + s.rewards[0].id)).toBe(false);
    expect(campaignWave(s, wave, true)).toBe(WAVE_CONFIGS[wave - 1]);
  }
});

it.each(["bell", "ferry"] as const)(
  "funds a single %s crew and pays once per wave",
  pact => {
    const { engine, s } = draft(2);
    s.rewards = [];
    s.stats.gold = 100;
    s.abilities[0].currentCooldown = 10000;
    expect(enlist(s, pact)).toBe(true);
    expect(enlist(s, pact)).toBe(false);
    engine.startNextWave();
    watchIncome(s);
    expect(s.stats.gold).toBe(pact === "ferry" ? 42 : 30);
    expect(s.abilities[0].currentCooldown).toBe(pact === "bell" ? 2000 : 10000);
  }
);

it("awards a seal once and excludes trials and escaped dragons", () => {
  const { s } = draft(4);
  s.stats.gold = 0;
  s.stats.bossesKilled = 1;
  s.trial = "bossDragon";
  settleCharter(s);
  expect(s.stats.gold).toBe(0);
  delete s.trial;
  settleCharter(s);
  settleCharter(s);
  expect(s.stats.gold).toBe(60);
  const missed = draft(4).s;
  settleCharter(missed);
  expect(missed.charterResult).toBe(false);
});

it("restores the village in order and grants the bell on boss waves", () => {
  const { s } = draft(3);
  s.rewards = [];
  s.stats.gold = 2820;
  const lives = s.stats.lives;
  expect(enlist(s, "ferry")).toBe(true);
  for (let i = 0; i < 3; i++) expect(rebuild(s)).toBe(true);
  expect(rebuild(s)).toBe(false);
  expect(s.stats.gold).toBe(0);
  s.stats.wave = 3;
  s.abilities[0].currentCooldown = 12000;
  watchIncome(s);
  expect(s.stats.lives).toBe(lives + 3);
  expect(s.abilities[0].currentCooldown).toBe(0);
});
