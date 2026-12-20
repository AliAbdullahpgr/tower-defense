import type { GameEngineState } from "./engine";
import type { Tower } from "./types";
import { offeredSortie } from "./campaign";

const milestones = [3, 8, 15];
const storageKey = "kingdom.rewards.claimed.v1";

function readClaims() {
  try {
    const total = Number(localStorage.getItem(storageKey));
    return Number.isSafeInteger(total) && total > 0 ? total : 0;
  } catch {
    return 0;
  }
}

function rankAt(total: number) {
  return milestones.filter(limit => limit <= total).length;
}

export function loadRank() {
  return rankAt(readClaims());
}

export function legacyText() {
  const total = readClaims();
  const rank = rankAt(total);
  return rank === milestones.length
    ? "Captain rank 3 · +60 HP and +9 damage"
    : `Captain rank ${rank} · ${total}/${milestones[rank]} rewards to unlock ${["Ranger", "Mend & royal banners", "Starfall Keep"][rank]}`;
}

const upgrades = {
  archery: {
    title: "Quickdraw",
    description: "Archer towers and ballistas fire 25% faster.",
    matches: (t: Tower) => t.type === "archer" || t.type === "ballista",
    apply: (t: Tower) => {
      t.fireRate *= 1.25;
    },
  },
  siege: {
    title: "Siege works",
    description: "Cannons and catapults deal 30% more damage.",
    matches: (t: Tower) => t.type === "cannon" || t.type === "catapult",
    apply: (t: Tower) => {
      t.damage = Math.round(t.damage * 1.3);
    },
  },
  arcane: {
    title: "Spellweave",
    description: "Magic, frost, poison and electric towers fire 20% faster.",
    matches: (t: Tower) =>
      ["mage", "frost", "poison", "lightning", "tesla"].includes(t.type),
    apply: (t: Tower) => {
      t.fireRate *= 1.2;
    },
  },
  sight: {
    title: "Eagle eye",
    description: "All ranged towers gain 12% more reach.",
    matches: (t: Tower) => t.fireRate > 0,
    apply: (t: Tower) => {
      t.range *= 1.12;
    },
  },
  guard: {
    title: "War banner",
    description: "Allied units deal +25% base damage.",
    matches: (t: Tower) => !!t.spawnsUnits,
    // The attack loop applies this bonus to existing and future allies.
    apply: () => {},
  },
};
type Upgrade = keyof typeof upgrades;
const keys = Object.keys(upgrades) as Upgrade[];
export interface Reward {
  id: Upgrade | "gold" | "lives" | "renew";
  title: string;
  description: string;
}

export function applyTowerBoons(s: GameEngineState, tower: Tower) {
  for (const id of keys) {
    const upgrade = upgrades[id];
    if (!upgrade.matches(tower)) continue;
    for (let i = 0; i < (s.boons[id] ?? 0); i++) upgrade.apply(tower);
  }
}

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function grantSize(s: GameEngineState) {
  return 65 + 5 * (s.stats.wave - Math.max(0, (s.pendingWaves ?? 1) - 1));
}

export function rollRewards(s: GameEngineState): Reward[] {
  const supplies: Reward[] = [
    {
      id: "gold",
      title: "Royal purse",
      description: `Gain ${grantSize(s)} gold to build or upgrade towers.`,
    },
    {
      id: "lives",
      title: "Sanctuary",
      description: "Gain 3 lives, even above your starting total.",
    },
  ];
  const available = keys.filter(id => id === "guard" || (s.boons[id] ?? 0) < 3);
  const relevant = available.filter(id => s.towers.some(upgrades[id].matches));
  const options: Reward[] = available.map(id => ({
    id,
    title: upgrades[id].title,
    description: upgrades[id].description,
  }));
  const result = [pick(supplies)];
  // Only offer a spell refill when there is meaningful cooldown to recover.
  const spent = s.abilities?.filter(a => a.currentCooldown > 8000) ?? [];
  if (spent.length)
    options.push({
      id: "renew",
      title: "Second wind",
      description:
        "Ready all spells immediately, including " +
        spent.map(a => a.name).join(" and ") +
        ".",
    });
  if (options.length) {
    result.push(
      pick(
        relevant.length
          ? options.filter(r => relevant.some(id => id === r.id))
          : options
      )
    );
  }
  while (result.length < 3) {
    result.push(
      pick(
        [
          ...options.filter(
            r =>
              r.id === "renew" ||
              r.id === "guard" ||
              relevant.includes(r.id as Upgrade)
          ),
          ...supplies,
        ].filter(r => !result.includes(r))
      )
    );
  }
  return result;
}

export function claimReward(s: GameEngineState, id: string): boolean {
  const sortie = id.startsWith("sortie:");
  if (sortie && !offeredSortie(s)) return false;
  const rewardId = sortie ? id.slice("sortie:".length) : id;
  const chosen = s.rewards.find(option => option.id === rewardId);
  if (!chosen || s.gameState !== "playing") return false;
  if (sortie) s.sorties = [...(s.sorties ?? []), s.stats.wave + 1];
  const key = chosen.id;
  if (key === "renew") {
    for (const ability of s.abilities) ability.currentCooldown = 0;
  } else if (key === "gold") {
    const gold = grantSize(s);
    s.stats.gold += gold;
    s.stats.goldEarned += gold;
  } else if (key === "lives") {
    s.stats.lives += 3;
  } else {
    s.boons[key] = (s.boons[key] ?? 0) + 1;
    const upgrade = upgrades[key];
    for (const tower of s.towers)
      if (upgrade.matches(tower)) upgrade.apply(tower);
  }
  s.rewards = [];
  const total = readClaims() + 1;
  try {
    localStorage.setItem(storageKey, String(total));
    const gained = Math.max(0, rankAt(total) - s.unlockedRank);
    s.unlockedRank += gained;
    const hero = s.alliedUnits?.find(u => u.id === "captain" && u.alive);
    if (hero) {
      hero.maxHp += 20 * gained;
      hero.hp += 20 * gained;
      hero.damage += 3 * gained;
    }
  } catch {
    // Private browsing can disable storage. The selected reward still applies.
  }
  return true;
}

export function prefersRanger() {
  try {
    return localStorage.getItem("kingdom.commander") === "ranger";
  } catch {
    return false;
  }
}

export function rewardScope(s: GameEngineState, id: Reward["id"]) {
  if (id === "gold" || id === "lives" || id === "renew") return "Immediate";
  const count =
    id === "guard"
      ? s.alliedUnits.filter(u => u.alive).length
      : s.towers.filter(upgrades[id].matches).length;
  const units =
    id === "guard"
      ? count === 1
        ? "ally"
        : "allies"
      : count === 1
        ? "tower"
        : "towers";
  return (
    (count ? count + " " + units + " + future" : "Future " + units) +
    " · Lv " +
    ((s.boons[id] ?? 0) + 1)
  );
}
