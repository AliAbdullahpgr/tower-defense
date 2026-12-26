import { WAVE_CONFIGS, ENEMY_DEFINITIONS } from "./constants";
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

// Reinforcements exchange only part of an escort. The named dispatch target,
// every boss and at least one of each original unit remain in the formation.
type Swap = [EnemyType, number, EnemyType, number, number];
const reserves: Partial<Record<number, Swap>> = {
  1: ["goblin", 3, "skeleton", 2, 640],
  2: ["leafbug", 3, "imp", 4, 420],
  3: ["skeleton", 4, "werewolf", 2, 710],
  4: ["firebug", 3, "scorpion", 2, 580],
  5: ["scorpion", 3, "firebug", 5, 380],
  6: ["leafbug", 5, "werewolf", 3, 610],
  7: ["firebug", 4, "scorpion", 2, 620],
  8: ["goblin", 6, "skeleton", 4, 850],
  9: ["scorpion", 3, "flyer", 2, 790],
  10: ["magmaCrab", 1, "armored", 1, 1250],
  11: ["firebug", 5, "flyer", 2, 730],
  12: ["scorpion", 3, "healer", 2, 1200],
  13: ["magmaCrab", 2, "tunneler", 3, 510],
  14: ["golem", 2, "darkKnight", 1, 1150],
  15: ["magmaCrab", 2, "flyer", 2, 870],
  16: ["scorpion", 4, "banshee", 4, 660],
  17: ["firebug", 6, "armored", 2, 1150],
  18: ["scorpion", 3, "tunneler", 2, 710],
  19: ["magmaCrab", 2, "troll", 2, 1400],
  20: ["firebug", 6, "flyer", 2, 840],
  21: ["golem", 3, "armored", 2, 1150],
  22: ["darkKnight", 1, "troll", 1, 960],
};

function roll(seed: number, wave: number) {
  let x = seed ^ Math.imul(wave, 0x9e3779b9);
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}

const tactics = [
  "Vanguard · Heavy escorts first",
  "Ambush · Fast escorts first",
  "Volley · Tight ranks",
  "Stragglers · Spaced ranks",
];
// Replay the short sequence so scouting never consumes randomness.
function tacticFor(seed: number, wave: number) {
  let current = 2 + (roll(seed, 1) & 1);
  for (let i = 2; i <= wave; i++) {
    const choice = roll(seed, i) % 3;
    current = choice >= current ? choice + 1 : choice;
  }
  return current;
}

export function formationHint(s: GameEngineState, wave: number) {
  if (
    s.trial ||
    s.campaignSeed === undefined ||
    !WAVE_CONFIGS[wave - 1] ||
    wave === 23
  )
    return "";
  return tactics[tacticFor(s.campaignSeed, wave)];
}

export function campaignWave(
  s: GameEngineState,
  wave: number,
  preview = false
) {
  const base = WAVE_CONFIGS[wave - 1];
  const plan = plans[wave];
  if (!base || s.trial) return base;
  const sortie = plan && (preview || s.sorties?.includes(wave));
  const groups = sortie
    ? base.enemies.map(g => (g.type === plan.replace ? plan.raiders : g))
    : base.enemies;
  if (s.campaignSeed === undefined || wave === 23)
    return sortie
      ? {
          ...base,
          enemies: [...groups].sort(
            (a, b) =>
              Number(a.type === base.bossType) -
              Number(b.type === base.bossType)
          ),
        }
      : base;
  const n = roll(s.campaignSeed, wave);
  const tactic = tacticFor(s.campaignSeed, wave);
  const swap = n & 4 ? reserves[wave] : undefined;
  const escort = groups
    .filter(g => !ENEMY_DEFINITIONS[g.type].isBoss)
    .map(g => ({ ...g }));
  if (swap) {
    const [from, remove, type, count, delay] = swap;
    const source = escort.find(g => g.type === from);
    if (source && source.count > remove) {
      source.count -= remove;
      const existing = escort.find(g => g.type === type);
      if (existing) existing.count += count;
      else escort.push({ type, count, delay });
    }
  }
  if (tactic === 0)
    escort.sort(
      (a, b) => ENEMY_DEFINITIONS[b.type].hp - ENEMY_DEFINITIONS[a.type].hp
    );
  if (tactic === 1)
    escort.sort(
      (a, b) =>
        ENEMY_DEFINITIONS[b.type].speed - ENEMY_DEFINITIONS[a.type].speed
    );
  if (tactic >= 2)
    for (const g of escort)
      g.delay = Math.round(
        g.delay * (tactic === 2 ? 0.7 : wave === 1 ? 1.08 : 1.25)
      );
  // Preserve existing multi-boss placement; the engine reserves the leader.
  const enemies = groups.map(g =>
    ENEMY_DEFINITIONS[g.type].isBoss ? g : escort.shift()!
  );
  return { ...base, enemies: [...enemies, ...escort] };
}

export function formationPreview(config: WaveConfig) {
  const counts = new Map<EnemyType, number>();
  let reserved = false;
  for (const g of config.enemies) {
    const reserve = !reserved && g.type === config.bossType && g.count > 0;
    if (reserve) reserved = true;
    const count = g.count - Number(reserve);
    if (count > 0) counts.set(g.type, (counts.get(g.type) ?? 0) + count);
  }
  if (config.bossType)
    counts.set(config.bossType, (counts.get(config.bossType) ?? 0) + 1);
  return [...counts].map(([type, count]) => ({ type, count }));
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
  if (
    s.trial ||
    s.lastStand ||
    s.stats.wave < 3 ||
    s.charterResult !== undefined
  )
    return;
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
