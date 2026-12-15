import { orderWave } from "../game/engine";
import type { GameEngine, GameEngineState } from "../game/engine";
import { ENEMY_DEFINITIONS, DIFFICULTY_MULTIPLIERS } from "../game/constants";
import { bossInfo } from "../game/bosses";
import { Hammer, X } from "lucide-react";

export default function FieldOrders({
  state: s,
  engine,
}: {
  state: GameEngineState;
  engine: GameEngine;
}) {
  const captain = s.alliedUnits.find(u => u.id === "captain" && u.alive);
  const marked = s.enemies.find(
    e => e.id === s.priorityId && e.alive && !e.dying
  );
  const charging = s.enemies.find(e => e.id === s.siegeCast?.id);
  const ready = s.abilities
    .filter(a => a.currentCooldown <= 0)
    .map(a => a.type);
  const counter = ready.includes("freezeWave")
    ? "Freeze"
    : ready.includes("lightningStorm")
      ? "Storm"
      : null;
  const repair =
    !s.trial &&
    s.stats.lives < DIFFICULTY_MULTIPLIERS[s.difficulty].lives &&
    s.repairWave !== orderWave(s);
  const rank = s.unlockedRank;
  const affordable = s.towers.filter(
    t => t.level < 3 && t.upgradeCost <= s.stats.gold
  ).length;
  const hint = s.command
    ? s.orderError ||
      (s.command === "royal-guard"
        ? "Tap the map to move your commander"
        : "Tap inside the circle to rally")
    : null;
  return (
    <>
      {!s.trial && (
        <aside className="field-orders">
          <button
            className="commander"
            aria-pressed={s.command === "royal-guard"}
            disabled={!captain}
            title={
              (s.ranger ? "Ranger" : "Captain") + " · H then choose a position"
            }
            onClick={() => engine.command("royal-guard")}
          >
            <span
              className="tower-art"
              style={{ backgroundPosition: "66.6667% 66.6667%" }}
            />
            <span>
              {captain
                ? (s.ranger ? "Ranger" : "Captain") + (rank ? " " + rank : "")
                : "Returns " + Math.ceil(s.guardReturnMs / 1000) + "s"}
              <span className="track">
                <i
                  style={{
                    width:
                      (captain
                        ? captain.hp / captain.maxHp
                        : 1 - s.guardReturnMs / 15000) *
                        100 +
                      "%",
                  }}
                />
              </span>
            </span>
          </button>
          {rank >= 2 &&
            captain &&
            s.healWave !== orderWave(s) &&
            s.alliedUnits.some(u => u.alive && u.hp < u.maxHp) && (
              <button
                className="repair-gate"
                title="Heal all allies by 60 once per wave"
                onClick={() => engine.mend()}
              >
                Mend +60
              </button>
            )}
          {repair && (
            <button
              className="repair-gate"
              title="Restore up to 3 lives once per wave"
              disabled={s.stats.gold < 100}
              onClick={() => engine.repair()}
            >
              <Hammer size={15} /> Repair · 100
            </button>
          )}
        </aside>
      )}
      <div className="field-news" role="status">
        {s.breach && (
          <span className="breach-alert">
            {s.breach.name} breached the gate · −{s.breach.damage}{" "}
            {s.breach.damage === 1 ? "life" : "lives"}
          </span>
        )}
        {s.siegeCast && charging ? (
          <span className="charge-alert">
            {bossInfo(charging.type)?.name ?? "Boss"} charging ·{" "}
            {Math.ceil(s.siegeCast.left / 1000)}s<br />
            {counter
              ? "Cast " + counter + " to interrupt"
              : "Prepare for a sprint"}
          </span>
        ) : s.exposedMs > 0 &&
          s.enemies.some(e => e.id === s.exposedId && !e.dying) ? (
          <span>Charge broken · +55% damage</span>
        ) : hint ? (
          <button onClick={() => engine.command(null)}>
            {hint} <X size={14} />
          </button>
        ) : marked ? (
          <button onClick={() => engine.prioritize(null)}>
            Focus ·{" "}
            {bossInfo(marked.type)?.name ?? ENEMY_DEFINITIONS[marked.type].name}{" "}
            · {Math.ceil(marked.hp)} HP <X size={14} />
          </button>
        ) : !s.trial &&
          orderWave(s) >= 4 &&
          orderWave(s) <= 5 &&
          !s.selectedTowerId &&
          !s.selectedTowerType &&
          !s.ward ? (
          <span>Hold the road to place a frost ward · once per wave</span>
        ) : s.stats.wave < 2 && !s.selectedTowerType && !s.selectedTowerId ? (
          <span>
            {s.waveInProgress
              ? "Tap an enemy to focus fire"
              : "Double-tap to zoom · Z entrance · X center · C palace · V follow"}
          </span>
        ) : !s.trial &&
          !s.waveInProgress &&
          s.stats.gold >= 300 &&
          affordable > 0 ? (
          <span>
            {affordable} {affordable === 1 ? "upgrade" : "upgrades"} available ·
            Tap a tower
          </span>
        ) : null}
      </div>
    </>
  );
}
