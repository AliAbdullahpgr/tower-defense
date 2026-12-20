import { it, expect } from "vitest";
import { campaignWave, formationHint, formationPreview } from "./campaign";
import { ENEMY_DEFINITIONS, WAVE_CONFIGS } from "./constants";
import { createInitialState } from "./engine";
import type { WaveConfig } from "./types";

function budget(w: WaveConfig, key: "hp" | "reward") {
  return w.enemies.reduce(
    (sum, g) => sum + g.count * ENEMY_DEFINITIONS[g.type][key],
    0
  );
}
it("keeps campaign rolls stable, protects escorts and caps variation cost", () => {
  const s = createInitialState();
  const distinct = WAVE_CONFIGS.map(() => new Set<string>());
  for (let seed = 0; seed < 16; seed++) {
    s.campaignSeed = seed;
    for (const [i, base] of WAVE_CONFIGS.entries()) {
      if (i > 0 && i < 22)
        expect(formationHint(s, i + 1)).not.toBe(formationHint(s, i));
      const wave = campaignWave(s, i + 1);
      expect(wave).toEqual(campaignWave(s, i + 1));
      for (const g of base.enemies) {
        const n = wave.enemies.find(e => e.type === g.type)?.count ?? 0;
        expect(n).toBeGreaterThan(0);
        if (ENEMY_DEFINITIONS[g.type].isBoss) expect(n).toBe(g.count);
      }
      expect(
        Math.abs(budget(wave, "hp") / budget(base, "hp") - 1)
      ).toBeLessThan(0.16);
      expect(
        Math.abs(budget(wave, "reward") - budget(base, "reward"))
      ).toBeLessThanOrEqual(30);
      distinct[i].add(
        JSON.stringify(
          formationPreview(wave).sort((a, b) => a.type.localeCompare(b.type))
        )
      );
    }
  }
  expect(distinct.slice(0, -1).every(set => set.size >= 2)).toBe(true);
});
