import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GameEngine } from "../../client/src/game/engine";
import {
  ENEMY_DEFINITIONS,
  GRID_COLS,
  GRID_ROWS,
  MAP_CONFIGS,
  TOWER_DEFINITIONS,
  WAVE_CONFIGS,
} from "../../client/src/game/constants";
import type {
  EnemyType,
  TowerType,
  MapId,
  Difficulty,
} from "../../client/src/game/types";

vi.mock("../../client/src/game/audio", () => ({
  SFX: new Proxy({}, { get: () => () => {} }),
}));

beforeEach(() => {
  let seed = 52;
  vi.spyOn(Math, "random").mockImplementation(
    () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("starts the trial clock once, after GPU preparation", () => {
  const schedule = vi.fn(() => 1);
  vi.stubGlobal("requestAnimationFrame", schedule);
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  const engine = new GameEngine(() => {});
  engine.startGame("serpentine", "normal", "bossDragon", true);
  expect(schedule).not.toHaveBeenCalled();
  engine.beginPreparedBattle();
  engine.beginPreparedBattle();
  expect(engine.getState().waveCountdown).toBe(30000);
  expect(schedule).toHaveBeenCalledTimes(1);
});

// Only substitute the browser clock and audio. All combat runs via GameEngine.loop.
function launch(
  map: MapId = "serpentine",
  difficulty: Difficulty = "normal",
  lastStand = false
) {
  let frame: FrameRequestCallback | undefined;
  let now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => {
    frame = fn;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {
    frame = undefined;
  });
  const engine = new GameEngine(() => {});
  engine.startGame(map, difficulty, undefined, false, lastStand);
  const state = engine.getState();
  function step() {
    if (!frame) throw Error("No frame scheduled in " + state.gameState);
    const fn = frame;
    frame = undefined;
    fn((now += 40));
  }
  return { engine, state, step, scheduled: () => !!frame };
}

it.each(Object.keys(TOWER_DEFINITIONS) as TowerType[])(
  "%s can deal damage and be sold",
  type => {
    const { engine, state, step } = launch("serpentine", "easy");
    const def = TOWER_DEFINITIONS[type];
    // The Paladin Shrine costs more than the Easy starting budget.
    if (state.stats.gold < def.cost) {
      engine.startNextWave();
      for (let i = 0; i < 150; i++) step();
      engine.activateAbility("lightningStorm");
      for (let i = 0; i < 100 && state.waveInProgress; i++) step();
      expect(state.stats.wavesSurvived).toBe(1);
    }
    if (state.rewards.length) engine.chooseReward(state.rewards[0].id);
    const gold = state.stats.gold;
    expect(engine.placeTower(0, 5, type)).toBe(false);
    expect(engine.placeTower(1, 4, type)).toBe(true);
    const tower = state.towers[0];
    expect(engine.placeTower(1, 4, "archer")).toBe(false);
    expect(state.stats.gold).toBe(gold - def.cost);
    engine.startNextWave();
    let spawned = false,
      shot = false,
      hit = false;
    for (let i = 0; i < 200; i++) {
      step();
      spawned ||= state.alliedUnits.some(u => u.towerId === tower.id);
      shot ||= state.projectiles.some(p => p.towerId === tower.id);
      hit ||= state.enemies.some(e => e.hp < e.maxHp);
    }
    if (def.spawnsUnits) expect(spawned).toBe(true);
    if (def.fireRate > 0) expect(shot).toBe(true);
    expect(hit).toBe(true);
    if (state.rewards.length) engine.chooseReward(state.rewards[0].id);
    const balance = state.stats.gold;
    expect(engine.sellTower(tower.id)).toBe(true);
    expect(state.stats.gold).toBe(balance + tower.sellValue);
    expect(engine.canPlaceTower(1, 4)).toBe(true);
    expect(state.alliedUnits.filter(u => u.towerId === tower.id)).toHaveLength(
      0
    );
  }
);

it("pauses, resumes and loses an undefended run", () => {
  const { engine, state, step, scheduled } = launch();
  engine.pauseGame();
  expect(scheduled()).toBe(false);
  engine.pauseGame();
  for (let n = 0; n < 10000 && state.gameState === "playing"; n++) {
    if (state.rewards.length) engine.chooseReward(state.rewards[0].id);
    step();
  }
  expect(state.gameState).toBe("defeat");
  expect(scheduled()).toBe(false);
});

function play(
  map: MapId,
  {
    endless = false,
    limit = 16,
    teslaAfterOpener = false,
    useAbilities = true,
    difficulty = "normal",
  }: {
    endless?: boolean;
    limit?: number;
    teslaAfterOpener?: boolean;
    useAbilities?: boolean;
    difficulty?: Difficulty;
  } = {}
) {
  const { engine, state, step } = launch(map, difficulty);
  if (endless) engine.toggleEndlessMode();
  const seen = new Set<EnemyType>();
  const order: TowerType[] = [
    "lightning",
    "tesla",
    "frost",
    "tesla",
    "mage",
    "tesla",
  ];
  const spots = state.waypoints.slice(1, -1).flatMap(([x, z]) => [
    [x + 1, z + 1],
    [x - 1, z - 1],
    [x + 1, z - 1],
    [x - 1, z + 1],
  ]);
  const cells = [...(MAP_CONFIGS[map].powerSpots ?? []), ...spots];
  let index = 0;
  for (
    let frame = 0;
    frame < 120000 && state.gameState === "playing";
    frame++
  ) {
    if (state.rewards.length) engine.chooseReward(state.rewards[0].id);
    if (!state.waveInProgress) {
      if (
        endless &&
        state.stats.wavesSurvived >= WAVE_CONFIGS.length &&
        seen.size === Object.keys(ENEMY_DEFINITIONS).length
      )
        break;
      engine.startNextWave();
    }
    if (frame % 25 === 0) {
      const type =
        teslaAfterOpener && index > 0 ? "tesla" : (order[index] ?? "tesla");
      const cell = cells.find(([x, z]) => engine.canPlaceTower(x, z));
      if (cell && index < limit && engine.placeTower(cell[0], cell[1], type))
        index++;
      if (index >= 4) for (const t of state.towers) engine.upgradeTower(t.id);
      if (useAbilities && state.enemies.length)
        engine.activateAbility("goldRush");
      if (
        useAbilities &&
        (state.enemies.length >= 5 || state.enemies.some(e => e.isBoss))
      ) {
        engine.activateAbility("freezeWave");
        engine.activateAbility("lightningStorm");
      }
    }
    step();
    for (const enemy of state.enemies) {
      seen.add(enemy.type);
      if (!Number.isFinite(enemy.x + enemy.y + enemy.hp))
        throw Error("Invalid " + enemy.type);
    }
  }
  console.log(
    map,
    endless ? "endless" : difficulty,
    limit,
    state.stats.gold,
    state.gameState,
    state.stats.wavesSurvived,
    state.stats.lives,
    seen.size
  );
  return { state, seen };
}

it.each(Object.keys(MAP_CONFIGS) as MapId[])(
  "wins the full normal campaign on %s",
  map => {
    const { state } = play(map);
    expect(state.gameState).toBe("victory");
    expect(state.stats.wavesSurvived).toBe(WAVE_CONFIGS.length);
    expect(state.stats.lives).toBeGreaterThan(0);
  },
  30000
);

it("encounters every enemy in a single endless run", () => {
  const { seen, state } = play("serpentine", { endless: true });
  expect([...seen].sort()).toEqual(Object.keys(ENEMY_DEFINITIONS).sort());
  expect(state.stats.wavesSurvived).toBeGreaterThan(WAVE_CONFIGS.length);
}, 30000);

it("rejects off-board coordinates without spending gold", () => {
  const { engine, state } = launch();
  const gold = state.stats.gold;
  for (const [x, z] of [
    [-1, 1],
    [GRID_COLS, 0],
    [3, -1],
    [3, GRID_ROWS],
    [0.5, 1],
    [1, NaN],
  ]) {
    expect(engine.canPlaceTower(x, z)).toBe(false);
    expect(engine.placeTower(x, z, "archer")).toBe(false);
  }
  expect(state.stats.gold).toBe(gold);
});

it("keeps every previewed enemy and ends each boss wave with its leader", () => {
  const { engine, state } = launch();
  for (const wave of WAVE_CONFIGS) {
    const preview = state.nextWavePreview;
    const offset = state.spawnQueue.length;
    if (offset === 0) engine.startNextWave();
    else {
      expect(engine.canSendNextWave()).toBe(true);
      engine.sendNextWaveDuringWave();
    }
    const queued = state.spawnQueue.slice(offset).map(e => e.type);
    const expected = preview.flatMap(g =>
      Array<EnemyType>(g.count).fill(g.type)
    );
    if (wave.bossType) {
      expect(expected).toContain(wave.bossType);
      expect(queued.at(-1)).toBe(wave.bossType);
    }
    expect(queued.sort(), "wave " + wave.waveNumber).toEqual(expected.sort());
  }
  expect(engine.canSendNextWave()).toBe(false);
});

it.runIf(process.env.COMBAT_BALANCE === "1")(
  "compares Serpentine tower budgets without abilities",
  () => {
    for (const difficulty of ["normal", "nightmare"] as const) {
      console.log("Storm opener then Tesla", difficulty);
      play("serpentine", {
        limit: 16,
        teslaAfterOpener: true,
        useAbilities: false,
        difficulty,
      });
      console.log("Mixed", difficulty);
      for (const limit of [4, 8, 16]) {
        const { state } = play("serpentine", {
          limit,
          useAbilities: false,
          difficulty,
        });
        expect(["victory", "defeat"]).toContain(state.gameState);
      }
    }
  },
  30000
);

// Controlled matchups supplement the unmodified campaigns above. Seed one
// paid placement and one queue entry, then let the ordinary game loop run.
it.each(Object.keys(ENEMY_DEFINITIONS) as EnemyType[])(
  "checks every tower against %s",
  enemy => {
    const hits: TowerType[] = [];
    const misses: TowerType[] = [];
    for (const type of Object.keys(TOWER_DEFINITIONS) as TowerType[]) {
      const { engine, state, step } = launch();
      const def = TOWER_DEFINITIONS[type];
      state.alliedUnits = []; // Isolate the tower from the captain in this damage matrix.
      state.stats.gold = def.cost;
      expect(engine.placeTower(2, 4, type)).toBe(true);
      engine.startNextWave();
      state.spawnQueue = [{ type: enemy, delay: 0, timer: 0 }];
      let hit = false;
      for (let i = 0; i < 375 && state.waveInProgress; i++) {
        step();
        const target = state.enemies.find(e => e.type === enemy);
        if (!target) continue;
        expect(Number.isFinite(target.hp)).toBe(true);
        if (enemy === "banshee" && (type === "poison" || type === "frost")) {
          expect(target.slowTimer).toBe(0);
          expect(target.poisonTimer).toBe(0);
        }
        if (target.hp < target.maxHp) {
          hit = true;
          break;
        }
      }
      if (ENEMY_DEFINITIONS[enemy].isFlying)
        expect(hit, type).toBe(!!def.isAirCapable);
      if (enemy === "banshee" && (type === "poison" || type === "frost"))
        expect(hit, type).toBe(false);
      if (hit) hits.push(type);
      else misses.push(type);
      engine.stopGame();
    }
    console.log(enemy, hits.length, "hit; no hit:", misses.join(","));
    expect(hits.length).toBeGreaterThan(0);
  }
);

import {
  bosses,
  bossPhase,
  bossDamage,
  bossPace,
} from "../../client/src/game/bosses";

it.each(bosses.map(b => b.type))(
  "plays a full single-boss challenge against %s",
  type => {
    const { engine, state: initial, step } = launch();
    engine.startGame("serpentine", "normal", type);
    const s = engine.getState();
    expect(initial.trial).toBeUndefined();
    expect(s.stats.lives).toBe(1);
    expect(s.nextWavePreview).toEqual([{ type, count: 1 }]);
    engine.toggleEndlessMode();
    expect(s.endlessMode).toBe(false);
    for (const [x, z] of [
      [5, 4],
      [9, 6],
      [13, 5],
      [6, 3],
      [8, 5],
      [10, 7],
      [12, 4],
      [4, 3],
      [14, 4],
      [5, 3],
      [6, 6],
      [8, 7],
      [10, 4],
    ]) {
      engine.placeTower(x, z, "tesla");
    }
    for (const t of s.towers) engine.upgradeTower(t.id);
    engine.startNextWave();
    engine.sendNextWaveDuringWave();
    expect(s.spawnQueue.map(i => i.type)).toEqual([type]);
    step();
    const enemy = s.enemies[0];
    expect(enemy.maxHp).toBe(GameEngine.previewBoss(type).enemies[0].maxHp);
    let split = false,
      freeze = false;
    for (let i = 0; i < 4000 && s.gameState === "playing"; i++) {
      if (!freeze && enemy.pathIndex >= 3) {
        engine.activateAbility("freezeWave");
        freeze = true;
      }
      step();
      if (
        s.enemies.filter(e => e.type === "splitterBoss" && !e.isBoss).length ===
        2
      )
        split = true;
    }
    if (type === "splitterBoss") expect(split).toBe(true);
    expect(s.gameState).toBe("victory");
    expect(s.stats.bossesKilled).toBe(1);
  }
);
it("applies each guard and speed phase at its threshold", () => {
  const unit = (type: Parameters<typeof GameEngine.previewBoss>[0]) =>
    GameEngine.previewBoss(type).enemies[0];
  const lion = unit("bossQuadrupedLion");
  lion.bossTime = 6200;
  expect(bossDamage(lion, false)).toBe(0.5);
  const wolf = unit("bossQuadrupedWolf");
  wolf.bossTime = 4100;
  expect(bossPace(wolf)).toBe(1.7);
  const horse = unit("bossQuadrupedHorse");
  horse.bossTime = 4200;
  expect(bossPhase(horse)).toBe("Ghost stride");
  const titan = unit("bossTitan");
  titan.hp = titan.maxHp * 0.29;
  expect(bossPace(titan)).toBe(2);
  expect(bossDamage(titan, true)).toBe(1.4);
  const stone = unit("bossQuadrupedStoneBear");
  expect(bossDamage(stone, true)).toBe(0.6);
  expect(bossDamage(stone, false)).toBe(1);
  const fire = unit("bossDragon");
  expect(bossDamage(fire, false)).toBe(0.8);
  fire.hp /= 2;
  expect(bossDamage(fire, false)).toBe(1);
});

it("infantry rally outside the tower and engage a real enemy", () => {
  const { engine, state, step } = launch();
  const [col, row] = [...state.powerSpots][0].split(",").map(Number);
  expect(engine.placeTower(col, row, "infantry")).toBe(true);
  for (let i = 0; i < 55; i++) step();
  const guard = state.alliedUnits.find(u => u.type === "soldier")!;
  expect(guard.type).toBe("soldier");
  expect(
    Math.hypot(
      guard.patrolX - state.towers[0].x,
      guard.patrolY - state.towers[0].y
    )
  ).toBeGreaterThan(30);
  for (let i = 0; i < 500 && !guard.attackTimer; i++) step();
  expect(guard.attackTimer).toBeGreaterThan(0);
  expect(guard.targetId).toBeTruthy();
});

it("protects the reward pause and grants one choice for each rushed wave", () => {
  const { engine, state, step } = launch();
  engine.startNextWave();
  engine.sendNextWaveDuringWave();
  state.spawnQueue = [];
  step();
  expect(state.pendingWaves).toBe(2);
  expect(new Set(state.rewards.map(r => r.id)).size).toBe(3);
  const timer = state.waveCountdown;
  engine.startNextWave();
  step();
  expect(state.waveCountdown).toBe(timer);
  expect(engine.chooseReward("fake")).toBe(false);
  for (let i = 0; i < 2; i++)
    expect(engine.chooseReward(state.rewards[0].id)).toBe(true);
  expect(state.rewards).toHaveLength(0);
  expect(engine.chooseReward("gold")).toBe(false);
  step();
  expect(state.waveCountdown).toBeLessThan(timer);
});
it("breaks the charge with Storm, opening a damage window", () => {
  const { engine, state, step } = launch();
  engine.startNextWave();
  state.spawnQueue = [{ type: "bossDragon", delay: 0, timer: 0 }];
  for (let i = 0; i < 80 && !state.siegeCast; i++) step();
  expect(state.siegeCast?.id).toBe(state.enemies[0].id);
  engine.activateAbility("lightningStorm");
  expect(state.siegeCast).toBeNull();
  expect(state.exposedMs).toBeGreaterThan(0);
  for (let i = 0; i < 150; i++) step();
  expect(state.exposedMs).toBe(0);
});
it("names the gate attacker and limits repairs", () => {
  const { engine, state, step } = launch();
  engine.startNextWave();
  state.spawnQueue = [{ type: "flyer", delay: 0, timer: 0 }];
  step();
  state.enemies[0].pathIndex = state.waypoints.length - 1;
  step();
  expect(state.breach).toMatchObject({ name: "Wyvern", damage: 4 });
  engine.repair();
  engine.repair();
  expect(state.stats.lives).toBe(19);
  expect(state.stats.gold).toBe(100);
});

it("reduces gate damage for a wounded boss", () => {
  const { engine, state, step } = launch();
  engine.startNextWave();
  state.spawnQueue = [{ type: "bossDragon", delay: 0, timer: 0 }];
  step();
  const dragon = state.enemies[0];
  dragon.hp = dragon.maxHp / 2;
  dragon.pathIndex = state.waypoints.length - 1;
  step();
  expect(state.breach?.damage).toBe(Math.ceil(dragon.damage / 2));
});
it("counts prep and combat as a single repair and mend window", () => {
  const { engine, state } = launch();
  state.stats.lives = 10;
  state.unlockedRank = 2;
  const hero = state.alliedUnits[0];
  hero.hp = 10;
  engine.mend();
  engine.repair();
  engine.startNextWave();
  engine.mend();
  engine.repair();
  expect(hero.hp).toBe(70);
  expect(state.stats.lives).toBe(13);
});
it("arms a road ward once per wave and triggers only on ground units", () => {
  const { engine, state, step } = launch();
  expect(engine.placeWard(0, 5)).toBe(false);
  state.stats.wave = 3;
  expect(engine.placeWard(0, 0)).toBe(false);
  expect(engine.placeWard(0, 5)).toBe(true);
  engine.startNextWave();
  expect(engine.placeWard(1, 5)).toBe(false);
  state.spawnQueue = [{ type: "flyer", delay: 0, timer: 0 }];
  step();
  expect(state.ward?.triggered).toBe(false);
  state.spawnQueue = [{ type: "bossQuadrupedWolf", delay: 0, timer: 0 }];
  step();
  expect(state.ward?.triggered).toBe(true);
  for (let i = 0; i < 155; i++) step();
  expect(state.ward?.left).toBe(0);
});
it("lets a player override targeting and release the mark", () => {
  const { engine, state, step } = launch();
  engine.startNextWave();
  state.spawnQueue = [
    { type: "flyer", delay: 0, timer: 0 },
    { type: "flyer", delay: 0, timer: 0 },
  ];
  step();
  step();
  const target = state.enemies[1];
  engine.prioritize(target.id);
  expect(state.priorityId).toBe(target.id);
  engine.placeTower(1, 4, "mage");
  step();
  expect(state.projectiles[0]?.targetId).toBe(target.id);
  engine.prioritize(target.id);
  expect(state.priorityId).toBeNull();
});

it("gives a full eight seconds for a matched counter", () => {
  const { engine, state, step } = launch();
  engine.startNextWave();
  state.spawnQueue = [{ type: "bossDragon", delay: 0, timer: 0 }];
  for (let i = 0; i < 80 && !state.siegeCast; i++) step();
  engine.activateAbility("freezeWave");
  expect(state.exposedMs).toBe(8000);
});
it("allows a single tower to shoot through firestorm", () => {
  const { engine, state, step } = launch();
  engine.placeTower(1, 4, "archer");
  engine.placeTower(1, 3, "archer");
  engine.startNextWave();
  state.spawnQueue = [{ type: "bossDragon", delay: 0, timer: 0 }];
  for (let i = 0; i < 180 && !state.fireMs; i++) step();
  expect(state.fireMs).toBe(3000);
  const [a, b] = state.towers;
  a.fireCooldown = b.fireCooldown = 1000;
  expect(engine.boostTower(a.id)).toBe(true);
  expect(engine.boostTower(b.id)).toBe(false);
  step();
  expect(a.fireCooldown).toBe(920);
  expect(b.fireCooldown).toBe(1000);
});
it("summons a pack when the howl finishes", () => {
  const { engine, state, step } = launch();
  engine.startNextWave();
  state.spawnQueue = [{ type: "bossQuadrupedWolf", delay: 0, timer: 0 }];
  for (let i = 0; i < 210; i++) step();
  expect(state.enemies.filter(e => e.type === "werewolf")).toHaveLength(3);
});

it("credits a surviving hydra head for the breach", () => {
  const { engine, state, step } = launch();
  engine.startNextWave();
  state.spawnQueue = [{ type: "splitterBoss", delay: 0, timer: 0 }];
  step();
  const hydra = state.enemies[0];
  hydra.hp = 1;
  engine.activateAbility("lightningStorm");
  const heads = state.enemies.filter(
    e => e.type === "splitterBoss" && !e.isBoss
  );
  expect(heads).toHaveLength(2);
  heads[0].pathIndex = state.waypoints.length - 1;
  step();
  expect(state.breach?.name).toBe("Hydra head");
});

it("lets rain and snow power a longer frost ward during preparation", () => {
  for (const map of ["serpentine", "starfall"] as const) {
    const { state, engine } = launch(map);
    state.stats.wave = 4;
    const [x, y] = state.waypoints[0];
    expect(engine.placeWard(x, y)).toBe(true);
    expect(state.ward?.left).toBe(8000);
    engine.startNextWave();
    expect(engine.placeWard(x, y)).toBe(false);
  }
});
it("plays a boss entrance and the final collapse at a readable tempo at 4x", () => {
  const { state, engine, step } = launch();
  engine.setSpeed(4);
  engine.startNextWave();
  state.spawnQueue = [{ type: "bossDragon", delay: 0, timer: 0 }];
  step();
  const boss = state.enemies[0];
  expect(state.arrivalId).toBe(boss.id);
  const start = boss.bossTime!;
  step();
  expect(boss.bossTime! - start).toBe(40);
  boss.hp = 1;
  engine.activateAbility("lightningStorm");
  for (let i = 0; i < 20; i++) step();
  expect(boss.dying).toBe(true);
  expect(state.rewards).toHaveLength(0);
  for (let i = 0; i < 14; i++) step();
  expect(state.rewards).toHaveLength(3);
  expect(state.speedMultiplier).toBe(4);
});

it("holds Last Stand for construction and isolates its five waves from campaign progress", () => {
  const { state: s, engine, step } = launch("serpentine", "normal", true);
  for (let i = 0; i < 1000; i++) step();
  expect(s.stats.wave).toBe(18);
  expect(s.waveInProgress).toBe(false);
  expect(s.stats.gold).toBe(6000);
  engine.toggleEndlessMode();
  expect(s.endlessMode).toBe(false);
  const spots = [
    ...(MAP_CONFIGS.serpentine.powerSpots ?? []),
    ...s.waypoints.slice(1, -1).flatMap(([x, z]) => [
      [x + 1, z + 1],
      [x - 1, z - 1],
      [x + 1, z - 1],
      [x - 1, z + 1],
    ]),
  ];
  let claims = 0;
  for (let f = 0; f < 50000 && s.gameState === "playing"; f++) {
    if (s.rewards.length) {
      expect(engine.chooseReward(s.rewards[1].id)).toBe(true);
      claims++;
    }
    if (!s.waveInProgress) {
      for (const [x, z] of spots) {
        if (s.towers.length >= 14) break;
        if (engine.canPlaceTower(x, z))
          engine.placeTower(
            x,
            z,
            (
              ["lightning", "tesla", "frost", "tesla", "mage", "tesla"] as const
            )[s.towers.length % 6]
          );
      }
      for (const tower of s.towers) {
        engine.upgradeTower(tower.id);
        engine.upgradeTower(tower.id);
      }
      engine.startNextWave();
    }
    if (f % 25 === 0 && s.enemies.length) {
      engine.activateAbility("goldRush");
      if (s.siegeCast || s.enemies.length > 6) {
        engine.activateAbility("lightningStorm");
        engine.activateAbility("freezeWave");
      }
    }
    step();
  }
  if (process.env.COMBAT_BALANCE)
    console.log(
      "Last stand",
      s.stats.wave,
      s.stats.lives,
      s.stats.gold,
      s.gameState,
      claims
    );
  expect(s.charterResult).toBeUndefined();
  expect(s.gameState).toBe("victory");
  expect(claims).toBe(4);
});

it("shares one time snare across free runes and leaves occupied runes to towers", () => {
  const { engine, state, step } = launch("serpentine");
  const [a, b, c] = MAP_CONFIGS.serpentine.powerSpots!;
  expect(engine.placeTower(a[0], a[1], "archer")).toBe(true);
  expect(engine.awakenRune(a[0], a[1])).toBe(false);
  engine.awakenRune(b[0], b[1]);
  expect(state.pulse).toBeUndefined();
  engine.startNextWave();
  expect(engine.awakenRune(b[0], b[1])).toBe(true);
  const first = state.pulse;
  expect(first?.left).toBe(4500);
  for (let i = 0; i < 120; i++) step();
  engine.awakenRune(c[0], c[1]);
  expect(state.pulse).toBe(first);
  expect(first?.left).toBe(0);
});

it("weakens successive Tesla jumps through a packed group", () => {
  const { engine, state, step } = launch("serpentine", "easy");
  state.alliedUnits = [];
  engine.placeTower(2, 4, "tesla");
  engine.startNextWave();
  state.spawnQueue = Array.from({ length: 6 }, () => ({
    type: "orc" as const,
    delay: 0,
    timer: 0,
  }));
  for (let i = 0; i < 50 && !state.enemies.some(e => e.hp < e.maxHp); i++)
    step();
  const damage = state.enemies.map(e => e.maxHp - e.hp).sort((a, b) => b - a);
  expect(damage).toHaveLength(6);
  expect(damage[5]).toBeGreaterThan(0);
  for (let i = 1; i < 6; i++) expect(damage[i]).toBeLessThan(damage[i - 1]);
});
