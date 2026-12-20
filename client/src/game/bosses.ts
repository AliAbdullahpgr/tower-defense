import type { Enemy, EnemyType } from "./types";

export const bosses = [
  {
    type: "bossDragon",
    name: "Cinderwing",
    title: "Crimson Wyrm",
    accent: "#ff8255",
    skill: "Molten scales",
    effect:
      "Takes 20% less direct damage above half health, then its scales crack.",
    counter: "Use poison early. Cast Storm after the scales crack.",
  },
  {
    type: "bossQuadrupedWolf",
    name: "Sköll",
    title: "Iron Wolf",
    accent: "#8acaff",
    skill: "Hunting rush",
    effect: "Sprints for two seconds every six seconds.",
    counter: "Cover the next bend with frost. Freeze during the rush.",
  },
  {
    type: "splitterBoss",
    name: "Viridia",
    title: "Chaos Hydra",
    accent: "#a4ec55",
    skill: "Severed heads",
    effect: "Splits into two faster heads with 35% of its life each.",
    counter: "Save splash damage for the split.",
  },
  {
    type: "bossQuadrupedLion",
    name: "Aurelion",
    title: "Crystal Lion",
    accent: "#ffce54",
    skill: "Prismatic guard",
    effect:
      "Reflective crystals halve direct damage for two seconds every eight seconds.",
    counter: "Poison keeps ticking through the guard.",
  },
  {
    type: "bossQuadrupedHorse",
    name: "Pale Rider",
    title: "Undead Steed",
    accent: "#57f8e1",
    skill: "Ghost stride",
    effect: "Runs through slows for three seconds every seven seconds.",
    counter: "Full freezes still stop the charge.",
  },
  {
    type: "dragon",
    name: "Vesper",
    title: "Ancient Dragon",
    accent: "#ce91ff",
    skill: "Skyborne",
    effect: "Flies over ground defenses, gaining speed below 35% health.",
    counter: "Cover the exit with Storm Towers or Tesla Coils.",
  },
  {
    type: "bossQuadrupedBear",
    name: "Ravok",
    title: "Demonic Bear",
    accent: "#ff6256",
    skill: "Blood frenzy",
    effect: "Gains up to 45% movement speed as its health falls.",
    counter: "Stack damage near the entrance and freeze late.",
  },
  {
    type: "bossQuadrupedStoneBear",
    name: "Tor Granite",
    title: "Stone Bear",
    accent: "#82e5ad",
    skill: "Granite hide",
    effect: "Resists 40% of physical projectile damage.",
    counter: "Build mages and lightning towers along long straights.",
  },
  {
    type: "bossSerpent",
    name: "Nyxara",
    title: "Abyssal Serpent",
    accent: "#d890ff",
    skill: "Shadow molt",
    effect: "Sheds poison, burning and slows once at half health.",
    counter: "Apply a fresh dose after the violet flash.",
  },
  {
    type: "bossTitan",
    name: "Calderon",
    title: "Dark Lord of the Cinder Host",
    accent: "#ff974a",
    skill: "Core rupture",
    effect:
      "At 30% health it doubles its pace, but takes 40% more direct damage.",
    counter: "Hold Freeze and Storm for the exposed core.",
  },
] as const;
export type BossType = (typeof bosses)[number]["type"];
export function bossInfo(type: EnemyType) {
  return bosses.find(b => b.type === type);
}
export function bossPhase(e: Enemy) {
  const life = e.hp / e.maxHp,
    t = e.bossTime ?? 0;
  switch (e.type) {
    case "bossDragon":
      return life > 0.5 ? "Molten scales" : "Exposed";
    case "bossQuadrupedWolf":
      return t % 6000 >= 4000 ? "Hunting rush" : "Stalking";
    case "bossQuadrupedLion":
      return t % 8000 >= 6000 ? "Prismatic guard" : "Prowling";
    case "bossQuadrupedHorse":
      return t % 7000 >= 4000 ? "Ghost stride" : "Galloping";
    case "bossTitan":
      return life <= 0.3 ? "Core rupture" : "Dormant core";
    case "dragon":
      return life <= 0.35 ? "Diving" : "Skyborne";
    case "bossSerpent":
      return e.molted ? "Shed skin" : "Shadow molt";
    default:
      return bossInfo(e.type)?.skill ?? "";
  }
}
export function bossPace(e: Enemy) {
  const phase = bossPhase(e);
  switch (phase) {
    case "Hunting rush":
      return 1.7;
    case "Core rupture":
      return 2;
    case "Diving":
      return 1.35;
    case "Blood frenzy":
      return 1 + 0.45 * (1 - e.hp / e.maxHp);
    default:
      return 1;
  }
}
export function bossDamage(e: Enemy, physical: boolean) {
  switch (bossPhase(e)) {
    case "Molten scales":
      return 0.8;
    case "Prismatic guard":
      return 0.5;
    case "Granite hide":
      return physical ? 0.6 : 1;
    case "Core rupture":
      return 1.4;
    default:
      return 1;
  }
}

export function siegeThreat(type: EnemyType) {
  switch (type) {
    case "bossDragon":
    case "dragon":
      return {
        kind: "fire",
        warning: "Firestorm · stalls towers for 3s",
        counter: "Freeze",
      };
    case "bossQuadrupedWolf":
      return {
        kind: "pack",
        warning: "Howl · calls three werewolves",
        counter: "Storm",
      };
    case "bossSerpent":
    case "bossQuadrupedBear":
      return {
        kind: "heal",
        warning: "Regrowth · heals 15% HP",
        counter: "Storm",
      };
    case "bossTitan":
    case "bossQuadrupedStoneBear":
      return {
        kind: "quake",
        warning: "Quake · damages all defenders",
        counter: "Freeze",
      };
    default:
      return {
        kind: "dash",
        warning: "Charge · sprints for the gate",
        counter: "Freeze",
      };
  }
}

// The HUD quotes the same gate damage as the simulation.
export function gateImpact(e:Enemy){
 return e.isBoss?Math.ceil(e.damage*Math.max(.25,e.hp/e.maxHp)):e.damage;
}
