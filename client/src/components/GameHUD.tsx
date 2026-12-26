import { useState } from "react";
import { waveInterest } from "../game/economy";
import { formationHint } from "../game/campaign";
import { bossInfo } from "../game/bosses";
import {
  Heart,
  Trophy,
  Skull,
  Pause,
  Play,
  House,
  Infinity as Endless,
  ChevronsRight,
  Flag,
  CircleHelp,
} from "lucide-react";
import type { GameEngineState, GameEngine } from "../game/engine";
import { ENEMY_DEFINITIONS } from "../game/constants";
interface GameHUDProps {
  state: GameEngineState;
  engine: GameEngine;
  onPause: () => void;
  onNextWave: () => void;
  onSendNextWave: () => void;
  onReturnToMenu: () => void;
  helpOpen: boolean;
  onToggleHelp: () => void;
}
export default function GameHUD({
  state,
  engine,
  onPause,
  onNextWave,
  onSendNextWave,
  onReturnToMenu,
  helpOpen,
  onToggleHelp,
}: GameHUDProps) {
  const {
    stats,
    waveInProgress,
    waveCountdown,
    gameState,
    endlessMode,
    speedMultiplier,
  } = state;
  const countdownSec = Math.ceil((waveCountdown || 0) / 1000);
  const total = state.trial ? 1 : stats.totalWaves;
  const ready = !waveInProgress && (endlessMode || stats.wave < total);
  const rush = waveInProgress && engine.canSendNextWave();
  const [scouting, setScouting] = useState<number | null>(null);
  const open =
    scouting === stats.wave && gameState === "playing" && !state.rewards.length;
  const upcoming = state.nextWavePreview
    .map(
      g =>
        (bossInfo(g.type)?.name ?? ENEMY_DEFINITIONS[g.type].name) +
        " ×" +
        g.count
    )
    .join("  ·  ");
  const tactic = formationHint(state, stats.wave + 1);
  const nextThreat = state.nextWavePreview.find(
    g => ENEMY_DEFINITIONS[g.type].isBoss
  );
  const wave = waveInProgress
    ? stats.wave
    : Math.min(stats.wave + 1, endlessMode ? Infinity : total);
  return (
    <header className="war-header">
      <div className="resources">
        <span
          title={
            state.trial
              ? "Gold"
              : "Gold · +" + waveInterest(stats.gold) + " interest at wave end"
          }
          className="money"
        >
          <img src="/art/gold.svg" width="24" height="24" alt="Gold" />
          {stats.gold.toLocaleString()}
        </span>
        <span title="Lives">
          <Heart fill="#ef646b" color="#ff8894" />
          {stats.lives}
        </span>
        <span title="Score" className="score">
          <Trophy />
          {stats.score.toLocaleString()}
        </span>
        <span title="Enemies defeated" className="kills">
          <Skull />
          {stats.enemiesKilled}
        </span>
      </div>
      <button
        type="button"
        className="waves"
        title="Scout the next wave"
        aria-expanded={open}
        disabled={!upcoming || gameState !== "playing"}
        onClick={() => setScouting(open ? null : stats.wave)}
      >
        <strong>
          <Flag size={15} />
          {state.lastStand && "Last Stand · "}
          {state.trial
            ? "Boss trial"
            : "Wave " + wave + (endlessMode ? "" : " / " + total)}
          {upcoming && (open ? " ▴" : " ▾")}
        </strong>
        <div className="track">
          <i style={{ width: (100 * wave) / Math.max(total, wave) + "%" }} />
        </div>
        <span>
          {waveInProgress
            ? state.enemies.filter(e => e.alive).length +
              state.spawnQueue.length +
              " remaining" +
              (state.enemies.some(e => e.isFlying && e.alive)
                ? " · Airborne"
                : "")
            : nextThreat
              ? (bossInfo(nextThreat.type)?.name ??
                  ENEMY_DEFINITIONS[nextThreat.type].name) +
                " · " +
                (tactic.split(" · ")[0] || "Boss")
              : upcoming || "Prepare defenses"}
        </span>
        {open && (
          <span className="scout-report">
            <b>
              {state.trial ? "Duel" : "Wave " + (stats.wave + 1)}
              {tactic ? " · " + tactic : ""}
            </b>
            <span>{upcoming}</span>
            {!state.trial && state.powerSpots.size > 0 && (
              <span>Tap an empty blue rune in battle to slow nearby foes for 4.5s · once per wave</span>
            )}
            {nextThreat && <span>{bossInfo(nextThreat.type)?.counter}</span>}
          </span>
        )}
      </button>
      <nav className="controls">
        <div className="speeds">
          {([1, 2, 4] as const).map(v => (
            <button
              key={v}
              aria-pressed={v === (state.siegeCast ? 1 : speedMultiplier)}
              onClick={() => engine.setSpeed(v)}
            >
              {v}×
            </button>
          ))}
        </div>
        {!state.trial && !state.lastStand && (
          <button
            title="Endless mode"
            aria-pressed={endlessMode}
            onClick={() => engine.toggleEndlessMode()}
          >
            <Endless />
          </button>
        )}
        <button
          title={gameState === "paused" ? "Resume" : "Pause"}
          onClick={onPause}
        >
          {gameState === "paused" ? <Play /> : <Pause />}
        </button>
        <button title="Return to menu" onClick={onReturnToMenu}>
          <House />
        </button>
        <button
          className="help-toggle"
          title="Battlefield help"
          aria-expanded={helpOpen}
          aria-pressed={helpOpen}
          onClick={onToggleHelp}
        >
          <CircleHelp />
        </button>
      </nav>
      {helpOpen && gameState === "playing" && (
        <div className="help-panel" role="dialog" aria-label="Battlefield help">
          <strong>Battlefield help</strong>
          <p>1–0, Q–Y select a tower</p>
          <p>Place towers on glowing rune pads</p>
          <p>Z entrance · X center · C palace</p>
          <p>V follow · F reverse · Home reset</p>
          <p>H commander · G skill · Space pause</p>
        </div>
      )}
      {(ready || rush) && gameState === "playing" && (
        <button
          className="launch"
          onClick={ready ? onNextWave : onSendNextWave}
        >
          <ChevronsRight />
          {ready ? "Send Wave" : "Rush Next"}
          {ready && countdownSec > 0 && <small>{countdownSec}s</small>}
        </button>
      )}
    </header>
  );
}
