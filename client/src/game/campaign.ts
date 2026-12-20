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
  2: {
    dispatch:
      "Mara, keeper of the West Bell, can draw the scouts into the marsh. The drowned guard will rise.",
    order: "Sound the West Bell",
    trade: "6 Scouts → 4 Skeletons",
    replace: "goblin",
    raiders: { type: "skeleton", count: 4, delay: 600 },
    ending:
      "Mara sounds the West Bell. The marsh families light a lantern for every scout who stayed behind.",
  },
  5: {
    dispatch:
      "The wyvern is hunting the last ferry. Captain Vale can lure it inland, through the wolf dens.",
    order: "Protect the ferry",
    trade: "1 Wyvern → 2 Werewolves",
    replace: "flyer",
    raiders: { type: "werewolf", count: 2, delay: 780 },
    ending: "The last ferry docks at dawn. Vale carries the children home.",
  },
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

interface Charter {
  story: string;
  goal: string;
  victory: string;
  achieved: (s: GameEngineState) => boolean;
}

export const charters: Record<GameEngineState["mapId"], Charter> = {
  serpentine: {
    story:
      "Calderon wants the bell that wakes the drowned. Mara’s village stands between him and the palace.",
    goal: "Stop Cinderwing at the valley",
    victory: "Mara rings the all-clear. The drowned fall silent.",
    achieved: s => s.stats.bossesKilled > 0,
  },
  crossroads: {
    story:
      "Captain Vale is bringing the wounded home. Hold the crossing until the last cart passes.",
    goal: "Finish wave 3 without a breach",
    victory: "Vale’s last cart crosses the bridge.",
    achieved: s => !Object.keys(s.losses).length,
  },
  spiral: {
    story:
      "The miners left a way out through the deep. Their guide demands payment in coin.",
    goal: "Save 350 gold by wave 3",
    victory: "The miners emerge into daylight.",
    achieved: s => s.stats.gold >= 350,
  },
  maze: {
    story:
      "The old keeper knows every passage. Let his sentries fight beside you.",
    goal: "Keep two troop towers through wave 3",
    victory: "The sentries lead the lost children home.",
    achieved: s => s.towers.filter(t => t.spawnsUnits).length >= 2,
  },
  starfall: {
    story:
      "The abbess can kindle a dying star, if her apprentices survive the siege.",
    goal: "Keep a Mage and Frost tower through wave 3",
    victory: "The star over the abbey burns bright again.",
    achieved: s =>
      ["mage", "frost"].every(type => s.towers.some(t => t.type === type)),
  },
  gauntlet: {
    story:
      "The royal smith needs your spare stone to seal a breach below the palace.",
    goal: "Slay Cinderwing with at most five towers built",
    victory: "The smith seals the lower gate.",
    achieved: s => s.stats.bossesKilled > 0 && s.stats.towersPlaced <= 5,
  },
};

export function savedCharter(map: GameEngineState["mapId"]) {
  try {
    return localStorage.getItem("palace.seal." + map) === "1";
  } catch {
    return false;
  }
}
export function settleCharter(s: GameEngineState) {
  if (s.trial || s.stats.wave < 3 || s.charterResult !== undefined) return;
  s.charterResult = charters[s.mapId].achieved(s);
  if (!s.charterResult) return;
  s.stats.gold += 60;
  s.stats.goldEarned += 60;
  try {
    localStorage.setItem("palace.seal." + s.mapId, "1");
  } catch {
    /* Optional local record. */
  }
}
