"use client";
import { weatherFor } from "../game/weather";

import { useEffect, useRef, useState } from "react";
import { Medal, Swords, Check } from "lucide-react";
import type { GameEngineState } from "../game/engine";
import { ENEMY_DEFINITIONS } from "../game/constants";
import { bossInfo, siegeThreat } from "../game/bosses";
import { gameUiTheme, panelStyle } from "../lib/game-ui-theme";
import { legacyText, rewardScope } from "../game/rewards";
import {
  charters,
  campaignWave,
  offeredSortie,
  formationHint,
  formationPreview,
} from "../game/campaign";
import styles from "./Rewards.module.css";

const icons = {
  thunder: "storm",
  harvest: "summon",
  oath: "shield",
  mark: "sight",
  sunder: "freeze",
  bounty: "gold",
  brand: "trophy",
  tempest: "storm",
  execution: "siege",
  renew: "freeze",
  gold: "treasure",
  lives: "shield",
  archery: "bow",
  siege: "siege",
  arcane: "book",
  sight: "sight",
  guard: "summon",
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
  const { rewards, stats } = state;
  const plan = offeredSortie(state);
  const [selected, setSelected] = useState<typeof rewards | null>(null);
  const active = !!plan && selected === rewards;
  const wave = campaignWave(state, stats.wave + 1, active);
  const nextWavePreview =
    active && wave ? formationPreview(wave) : state.nextWavePreview;
  const tactic = formationHint(state, stats.wave + 1);
  const nextBoss =
    nextWavePreview.find(g => g.type === wave?.bossType) ??
    nextWavePreview.find(g => ENEMY_DEFINITIONS[g.type].isBoss);
  const panel = useRef<HTMLDivElement>(null);
  const onChoose = useRef(choose);
  useEffect(() => {
    onChoose.current = id => choose(active ? "sortie:" + id : id);
  }, [choose, active]);
  useEffect(() => {
    if (!rewards.length) return;
    const buttons = panel.current!.querySelectorAll("button");
    const previous = document.activeElement;
    panel
      .current!.querySelector<HTMLButtonElement>('[aria-keyshortcuts="1"]')
      ?.focus({ preventScroll: true });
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
  const weather = weatherFor(state.mapId, stats.wave + 1);
  return (
    <div className={styles.shade} style={{ background: gameUiTheme.veil }}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="reward-title"
        className={styles.panel}
        style={{ ...panelStyle({ glow: true }), padding: undefined }}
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
          · {stats.lives} lives left · {stats.gold.toLocaleString()} gold
        </p>
        {stats.wave <= 3 && !state.trial && (
          <p className={styles.intel} style={{ color: "#ffdc96" }}>
            {state.charterResult === undefined
              ? charters[state.mapId].goal + " · +60 gold"
              : state.charterResult
                ? charters[state.mapId].victory + " +60 gold"
                : "Royal seal missed · " + charters[state.mapId].goal}
          </p>
        )}
        {nextBoss && (
          <p className={styles.intel}>
            {bossInfo(nextBoss.type)?.name} ·{" "}
            {siegeThreat(nextBoss.type).warning}
            <br />
            Save {siegeThreat(nextBoss.type).counter} for the interrupt. Wounds
            reduce gate damage.
          </p>
        )}
        {plan && (
          <div className={styles.dispatch}>
            <p>{plan.dispatch}</p>
            <button
              type="button"
              aria-pressed={active}
              onClick={() => setSelected(active ? null : rewards)}
            >
              {active ? (
                <Check size={18} aria-hidden />
              ) : (
                <Swords size={18} aria-hidden />
              )}
              <strong>{plan.order}</strong>
              <span>{plan.trade}</span>
              <small>{active ? "Selected" : "Optional"}</small>
            </button>
          </div>
        )}
        {weather !== "Clear" && stats.wave >= 3 && (
          <p className={styles.intel}>
            {weather} · Hold the road for an 8s frost ward (+2s).
          </p>
        )}
        <h2 id="reward-title">Choose a blessing</h2>
        {tactic && (
          <p className={styles.intel} style={{ color: "#ffdc96" }}>
            {tactic}
          </p>
        )}
        {nextWavePreview.length > 0 && (
          <p className={styles.intel} aria-live="polite">
            {plan ? `Wave ${stats.wave + 1}` : "Up next"} ·{" "}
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
            const art = icons[id];
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChoose.current(id)}
                aria-keyshortcuts={String(i + 1)}
              >
                <kbd>{i + 1}</kbd>
                <span className={styles.icon}>
                  <img
                    src={"/art/" + art + ".svg"}
                    alt=""
                    width="66"
                    height="66"
                  />
                </span>
                <strong>{title}</strong>
                <span>{description}</span>
                <small>{rewardScope(state, id)}</small>
              </button>
            );
          })}
        </div>
        {state.lastStand ? (
          <p className={styles.intel}>Last Stand · Unranked</p>
        ) : (
          <Legacy key={state.pendingWaves} />
        )}
      </div>
    </div>
  );
}
