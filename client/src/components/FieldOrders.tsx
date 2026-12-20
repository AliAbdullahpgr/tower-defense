import { orderWave } from "../game/engine";
import type { GameEngine, GameEngineState } from "../game/engine";
import { ENEMY_DEFINITIONS, DIFFICULTY_MULTIPLIERS } from "../game/constants";
import { siegeThreat, bossInfo } from "../game/bosses";
import { Hammer, ShieldCheck, Crosshair, X } from "lucide-react";
import { heroProgress, heroReady } from "../game/guards";
import styles from "./Hero.module.css";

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
  const threat = charging ? siegeThreat(charging.type) : null;
  const preferred =
    threat &&
    ready.includes(
      threat.counter === "Storm" ? "lightningStorm" : "freezeWave"
    );
  const counter = preferred
    ? threat.counter
    : ready.includes("freezeWave")
      ? "Freeze"
      : ready.includes("lightningStorm")
        ? "Storm"
        : null;
  const repair =
    !s.trial &&
    s.stats.lives < DIFFICULTY_MULTIPLIERS[s.difficulty].lives &&
    s.repairWave !== orderWave(s);
  const rank = s.unlockedRank;
  const hero = heroProgress(s);
  const name = s.ranger ? "Ranger" : "Captain";
  const skill = s.ranger ? "Volley" : "Shield";
  const available = heroReady(s, captain);
  const effect = s.ranger
    ? `Hit up to ${hero.arrows} nearby enemies for ${hero.volleyDamage} each. Targets marked enemies first, then flyers.`
    : `Block melee damage to the Captain for ${hero.shieldSeconds}s.`;
  const detail = s.heroShieldMs
    ? Math.ceil(s.heroShieldMs / 1000) + "s left"
    : !s.waveInProgress || s.heroSkillWave === s.stats.wave
      ? "Next wave"
      : !available
        ? "No targets"
        : s.ranger
          ? hero.arrows + " × " + hero.volleyDamage
          : hero.shieldSeconds + "s block";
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
          <div className={styles.row}>
            <button
              className="commander"
              aria-keyshortcuts="H"
              aria-pressed={s.command === "royal-guard"}
              disabled={!captain}
              title={`${name} · Rank ${rank} · ${hero.hp} HP · ${hero.damage} damage. H then choose a position. Each battle level adds 10 HP, 2 damage and improves ${skill}.`}
              onClick={() => engine.command("royal-guard")}
            >
              <span
                className="tower-art"
                style={{
                  backgroundPosition: s.ranger
                    ? "0% 66.6667%"
                    : "66.6667% 66.6667%",
                }}
              />
              <span>
                {captain
                  ? name + " · Lv " + hero.level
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
                <small className={styles.progress}>
                  {hero.next
                    ? `${hero.kills}/${hero.next} team kills`
                    : "Max level"}
                </small>
              </span>
            </button>
            {captain && (
              <button
                className={styles.skill}
                data-active={!!s.heroShieldMs}
                aria-keyshortcuts="G"
                aria-label={`${skill}, ${detail}. ${effect} Once per wave.`}
                title={`${skill} (G) · ${effect} Once per wave.`}
                disabled={!available}
                onClick={() => engine.heroSkill()}
              >
                {s.ranger ? <Crosshair size={17} /> : <ShieldCheck size={17} />}
                <span>
                  {skill} <kbd>G</kbd>
                  <small>{detail}</small>
                </span>
              </button>
            )}
          </div>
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
        {s.lastStand && s.stats.wave===18 && !s.selectedTowerId && !s.selectedTowerType ? (
          <span>Build freely · Send wave 19 when ready</span>
        ) : s.siegeCast && charging ? (
          <button
            className="charge-alert"
            disabled={!counter}
            onClick={() => {
              if (counter && engine.getState().siegeCast?.id === charging.id)
                engine.activateAbility(
                  counter === "Freeze" ? "freezeWave" : "lightningStorm"
                );
            }}
          >
            <span>
              {bossInfo(charging.type)?.name ?? "Boss"} · {threat?.warning}
            </span>
            <strong>
              {counter ? "Tap to cast " + counter : "Spells recharging"} ·{" "}
              {Math.ceil(s.siegeCast.left / 1000)}s left
            </strong>
            <i
              aria-hidden
              style={{
                transform:
                  "scaleX(" + s.siegeCast.left / s.siegeCast.total + ")",
              }}
            />
          </button>
        ) : s.exposedMs > 0 &&
          s.enemies.some(e => e.id === s.exposedId && !e.dying) ? (
          <span>
            Charge broken · +55% damage · {Math.ceil(s.exposedMs / 1000)}s
          </span>
        ) : hint ? (
          <button onClick={() => engine.command(null)}>
            {hint} <X size={14} />
          </button>
        ) : s.fireMs > 0 ? (
          <span>
            Firestorm · {Math.ceil(s.fireMs / 1000)}s{" "}
            {s.boost?.wave !== s.stats.wave
              ? "· Hold a tower to rescue it"
              : ""}
          </span>
        ) : marked ? (
          <button onClick={() => engine.prioritize(null)}>
            Focus ·{" "}
            {marked.type === "splitterBoss" && !marked.isBoss
              ? "Hydra head"
              : (bossInfo(marked.type)?.name ??
                ENEMY_DEFINITIONS[marked.type].name)}{" "}
            · {Math.ceil(marked.hp)} HP <X size={14} />
          </button>
        ) : s.enemies.some(
            e =>
              e.type === "splitterBoss" &&
              !e.isBoss &&
              e.alive &&
              !e.dying &&
              !e.reached
          ) ? (
          <span>
            Hydra heads left ·{" "}
            {
              s.enemies.filter(
                e =>
                  e.type === "splitterBoss" &&
                  !e.isBoss &&
                  e.alive &&
                  !e.dying &&
                  !e.reached
              ).length
            }{" "}
            · Cover the gate
          </span>
        ) : s.waveInProgress && s.pulse && s.pulse.left > 0 ? (
          <span>Time snare · {Math.ceil(s.pulse.left / 1000)}s</span>
        ) : s.waveInProgress && !s.trial && !s.pulse &&
          [3, 19].includes(s.stats.wave) &&
          [...s.powerSpots].some(cell => !s.towerCells.has(cell)) ? (
          <span>Tap a blue rune to slow nearby enemies</span>
        ) : s.boost && s.boost.left > 0 ? (
          <span>Double speed · {Math.ceil(s.boost.left / 1000)}s</span>
        ) : s.waveInProgress &&
          [2, 5].includes(s.stats.wave) &&
          !s.boost &&
          s.towers.length > 0 ? (
          <span>Hold a tower for double speed · once per wave</span>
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
