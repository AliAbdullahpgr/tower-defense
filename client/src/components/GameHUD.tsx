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
}
export default function GameHUD({
  state,
  engine,
  onPause,
  onNextWave,
  onSendNextWave,
  onReturnToMenu,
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
  const upcoming = [...state.nextWavePreview]
    .sort(
      (a, b) =>
        Number(b.type.startsWith("boss")) - Number(a.type.startsWith("boss"))
    )
    .map(g => ENEMY_DEFINITIONS[g.type].name + " ×" + g.count)
    .join("  ·  ");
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
              : "Gold · +" +
                Math.min(75, Math.floor(stats.gold * 0.02)) +
                " interest at wave end"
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
      <div className="waves" title={upcoming}>
        <strong>
          <Flag size={15} />
          {state.trial
            ? "Boss trial"
            : "Wave " + wave + (endlessMode ? "" : " / " + total)}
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
            : state.nextWavePreview.some(g => g.type === "flyer") &&
                !state.nextWavePreview.some(g => g.type.startsWith("boss"))
              ? "Wyverns · Build Mage or Frost"
              : upcoming || "Prepare defenses"}
        </span>
      </div>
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
        {!state.trial && (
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
      </nav>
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
