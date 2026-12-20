import { WAVE_CONFIGS } from "./constants";
import type { GameEngineState } from "./engine";

type Pact = "ferry" | "bell";
type Realm = GameEngineState & {
  westWatch?: { pact: Pact; wave: number; level: number };
};
export function watch(s: Realm) {
  return s.westWatch;
}
export function enlist(s: Realm, pact: Pact) {
  if (
    s.gameState !== "playing" ||
    s.trial ||
    s.rewards.length ||
    s.westWatch ||
    s.stats.gold < 70
  )
    return false;
  s.stats.gold -= 70;
  s.westWatch = { pact, wave: s.stats.wave, level: 0 };
  return true;
}
export function watchIncome(s: Realm) {
  const outpost = s.westWatch;
  if (!outpost || outpost.wave >= s.stats.wave) return;
  outpost.wave = s.stats.wave;
  if (outpost.level >= 2 && s.stats.wave % 3 === 0) s.stats.lives++;
  if (outpost.level >= 3 && WAVE_CONFIGS[s.stats.wave - 1]?.isBoss) {
    for (const spell of s.abilities) spell.currentCooldown = 0;
  }
  if (outpost.pact === "ferry") {
    s.stats.gold += 12;
    s.stats.goldEarned += 12;
  } else
    for (const spell of s.abilities)
      spell.currentCooldown = Math.max(0, spell.currentCooldown - 8000);
}

export const village = [
  { name: "Shelter the families", cost: 350, benefit: "+2 palace lives" },
  {
    name: "Rebuild the infirmary",
    cost: 800,
    benefit: "Recover 1 life every third wave",
  },
  {
    name: "Restore the great bell",
    cost: 1600,
    benefit: "Ready all spells every boss wave",
  },
] as const;
export function rebuild(s: Realm) {
  const outpost = s.westWatch;
  if (!outpost || s.gameState !== "playing" || s.trial || s.rewards.length)
    return false;
  const project = village[outpost.level];
  if (!project || s.stats.gold < project.cost) return false;
  s.stats.gold -= project.cost;
  outpost.level++;
  if (outpost.level === 1) s.stats.lives += 2;
  return true;
}
