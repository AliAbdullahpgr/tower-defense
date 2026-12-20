import { afterEach, expect, it, vi } from "vitest";
import type { GameEngineState } from "./engine";
import type { Tower } from "./types";
import { applyTowerBoons, claimReward, loadRank, rollRewards } from "./rewards";

function archer() {
  return { type: "archer", range: 3.5, fireRate: 1.5 } as Tower;
}
function run() {
  return {
    gameState: "playing",
    unlockedRank: 0,
    stats: { wave: 1, lives: 10, gold: 0, goldEarned: 0 },
    boons: {},
    rewards: [],
    towers: [archer()],
  } as unknown as GameEngineState;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("offers three distinct choices including a relevant upgrade and supplies", () => {
  const s = run();
  for (let i = 0; i < 50; i++) {
    const ids = rollRewards(s).map(r => r.id);
    expect(new Set(ids).size).toBe(3);
    expect(ids.some(id => id === "archery" || id === "sight")).toBe(true);
    expect(ids.some(id => id === "gold" || id === "lives")).toBe(true);
  }
  s.boons = { archery: 3, siege: 3, sight: 3, arcane: 3, guard: 3 };
  expect(
    rollRewards(s)
      .map(r => r.id)
      .sort()
  ).toEqual(["gold", "guard", "lives"]);
});

it("applies a choice once to existing and future towers even without storage", () => {
  vi.stubGlobal("localStorage", undefined);
  vi.spyOn(Math, "random").mockReturnValue(0);
  const s = run();
  s.rewards = rollRewards(s);
  expect(claimReward(s, "unknown")).toBe(false);
  expect(claimReward(s, "archery")).toBe(true);
  expect(claimReward(s, "archery")).toBe(false);
  const future = archer();
  applyTowerBoons(s, future);
  expect(future.fireRate).toBe(1.875);
  expect(s.towers[0].fireRate).toBe(future.fireRate);
});

it("persists captain progression across runs only on successful claims", () => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: store.get.bind(store),
    setItem: store.set.bind(store),
  });
  for (let i = 1; i <= 16; i++) {
    const s = run();
    s.rewards = rollRewards(s);
    expect(claimReward(s, s.rewards[0].id)).toBe(true);
    expect(claimReward(s, "gold")).toBe(false);
    expect(loadRank()).toBe(i < 3 ? 0 : i < 8 ? 1 : i < 15 ? 2 : 3);
    expect(s.unlockedRank).toBe(loadRank());
  }
});

it("Second wind restores spells once", () => {
  const s = run();
  s.abilities = [
    { currentCooldown: 12000 } as GameEngineState["abilities"][number],
  ];
  s.rewards = [{ id: "renew", title: "Second wind", description: "" }];
  expect(claimReward(s, "renew")).toBe(true);
  expect(s.abilities[0].currentCooldown).toBe(0);
  expect(claimReward(s, "renew")).toBe(false);
});
