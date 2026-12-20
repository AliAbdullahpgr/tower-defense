import { WAVE_CONFIGS } from "./constants";
import type { GameEngineState } from "./engine";
import type { EnemyType, WaveConfig } from "./types";

interface Sortie {
  dispatch: string;
  order: string;
  trade: string;
  replace: EnemyType;
  raiders: WaveConfig["enemies"][number];
  ending: string;
}

// Keep the wave's leader and bonus intact. Replacement bounties are
// within ten gold of the original group, including on the final approach.
const plans: Partial<Record<number, Sortie>> = {
  10: {
    dispatch: "The outer watch is burning. Its archers still have one volley.",
    order: "Cover the skies",
    trade: "5 Wyverns → 7 Burrowers",
    replace: "flyer",
    raiders: { type: "tunneler", count: 7, delay: 550 },
    ending:
      "The archers of the outer watch carry the first palace banner home.",
  },
  14: {
    dispatch: "Calderon’s iron column is crossing the chapel bridge.",
    order: "Drop the bridge",
    trade: "4 Juggernauts → 10 Firebugs",
    replace: "armored",
    raiders: { type: "firebug", count: 10, delay: 310 },
    ending: "The palace masons lay the first stone of a new chapel bridge.",
  },
  18: {
    dispatch:
      "The millers can flood the lava channel. It will cost them the mill.",
    order: "Open the sluice",
    trade: "5 Magma Crabs → 4 Wyverns",
    replace: "magmaCrab",
    raiders: { type: "flyer", count: 4, delay: 500 },
    ending: "The King sends his own carpenters to rebuild the mill.",
  },
  22: {
    dispatch:
      "The palace bell can scatter the dead. Calderon’s iron guard will hear it too.",
    order: "Ring the bell",
    trade: "8 Banshees → 6 Juggernauts",
    replace: "banshee",
    raiders: { type: "armored", count: 6, delay: 850 },
    ending:
      "For the second time today, the palace bell rings. This time the city sings back.",
  },
};

export function offeredSortie(s: GameEngineState) {
  // Stacked clears have several drafts but only one unlaunched wave.
  if (s.trial || s.pendingWaves !== 1 || s.waveInProgress) return;
  return plans[s.stats.wave + 1];
}

export function campaignWave(
  s: GameEngineState,
  wave: number,
  preview = false
) {
  const base = WAVE_CONFIGS[wave - 1];
  const plan = plans[wave];
  if (!base || !plan || s.trial || !(preview || s.sorties?.includes(wave)))
    return base;
  return {
    ...base,
    enemies: base.enemies.map(group =>
      group.type === plan.replace ? { ...plan.raiders } : group
    ),
  };
}

export function campaignEnding(s: GameEngineState) {
  const last = s.sorties?.at(-1);
  const ending = last && plans[last]?.ending;
  return (
    "Calderon has fallen. " +
    (ending ||
      "At dawn, the King’s Palace opens its gates to the returning families.")
  );
}
