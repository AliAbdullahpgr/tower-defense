"use client";

import { useEffect, useRef, useState } from "react";
import {
  Coins,
  Crosshair,
  Flag,
  Heart,
  Medal,
  Sparkles,
  Target,
  Bomb,
} from "lucide-react";
import type { GameEngineState } from "../game/engine";
import { ENEMY_DEFINITIONS } from "../game/constants";
import { bossInfo, siegeThreat } from "../game/bosses";
import { legacyText } from "../game/rewards";
import styles from "./Rewards.module.css";

const icons = {
  gold: Coins,
  lives: Heart,
  archery: Target,
  siege: Bomb,
  arcane: Sparkles,
  sight: Crosshair,
  guard: Flag,
};

export function Legacy() {
  const [label, setLabel] = useState("");
  useEffect(() => setLabel(legacyText()), []);
  return (
    <span className={styles.legacy}>
      <Medal size={16} aria-hidden />
      {label}
    </span>
  );
}

export default function Rewards({
  state,
  choose,
}: {
  state: GameEngineState;
  choose: (id: string) => void;
}) {
  const { rewards, stats, nextWavePreview } = state;
  const nextBoss = nextWavePreview.find(g => ENEMY_DEFINITIONS[g.type].isBoss);
  const panel = useRef<HTMLDivElement>(null);
  const onChoose = useRef(choose);
  useEffect(() => {
    onChoose.current = choose;
  }, [choose]);
  useEffect(() => {
    if (!rewards.length) return;
    const buttons = panel.current!.querySelectorAll("button");
    const previous = document.activeElement;
    buttons[0]?.focus({ preventScroll: true });
    function keyboard(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (/^[123]$/.test(event.key)) {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) onChoose.current(rewards[Number(event.key) - 1].id);
      } else if (event.key === "Tab" || event.key.startsWith("Arrow")) {
        event.preventDefault();
        event.stopPropagation();
        const current = Array.from(buttons).findIndex(
          button => button === document.activeElement
        );
        const backward =
          event.shiftKey || ["ArrowLeft", "ArrowUp"].includes(event.key);
        buttons[
          (current + buttons.length + (backward ? -1 : 1)) % buttons.length
        ].focus();
      }
    }
    window.addEventListener("keydown", keyboard, true);
    return () => {
      window.removeEventListener("keydown", keyboard, true);
      if (previous instanceof HTMLElement)
        previous.focus({ preventScroll: true });
    };
  }, [rewards]);
  if (!rewards.length) return null;
  return (
    <div className={styles.shade}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="reward-title"
        className={styles.panel}
      >
        <div className={styles.wave}>
          Wave {stats.wave - Math.max(0, state.pendingWaves - 1)}{" "}
          {Object.keys(state.waveLosses).length ? "survived" : "cleared"}
          {state.pendingWaves > 1 && ` · ${state.pendingWaves} rewards left`}
        </div>
        <p className={styles.intel}>
          {Object.entries(state.waveLosses)
            .map(([name, n]) => name + " −" + n)
            .join(" · ") || "Gate held"}{" "}
          · {stats.lives} lives left
        </p>
        {nextBoss && (
          <p className={styles.intel}>
            {bossInfo(nextBoss.type)?.name} ·{" "}
            {siegeThreat(nextBoss.type).warning}
            <br />
            Save {siegeThreat(nextBoss.type).counter} for the interrupt. Wounds
            reduce gate damage.
          </p>
        )}
        <h2 id="reward-title">Choose a reward</h2>
        {nextWavePreview.length > 0 && (
          <p className={styles.intel}>
            Up next ·{" "}
            {nextWavePreview
              .map(
                ({ type, count }) =>
                  `${count} × ${ENEMY_DEFINITIONS[type].name}`
              )
              .join(" · ")}
          </p>
        )}
        {nextWavePreview.some(g => g.type === "flyer") && (
          <p className={styles.intel}>
            Flying enemies · Place Mage or Frost on the next bend.
          </p>
        )}
        {nextWavePreview.some(g => g.type === "armored") && (
          <p className={styles.intel}>
            Armor resists arrows · Use magic or lightning.
          </p>
        )}
        <div className={styles.cards}>
          {rewards.map(({ id, title, description }, i) => {
            const Icon = icons[id];
            return (
              <button
                key={id}
                type="button"
                onClick={() => choose(id)}
                aria-keyshortcuts={String(i + 1)}
              >
                <kbd>{i + 1}</kbd>
                <span className={styles.icon}>
                  <Icon aria-hidden size={25} />
                </span>
                <strong>{title}</strong>
                <span>{description}</span>
                <small>
                  {id === "gold" || id === "lives" ? "Instant" : "This run"}
                </small>
              </button>
            );
          })}
        </div>
        <Legacy key={state.pendingWaves} />
      </div>
    </div>
  );
}
