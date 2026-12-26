import { useRef, useState, useEffect } from "react";
import { X } from "lucide-react";
import type { GameEngine, GameEngineState } from "../game/engine";
import type { TowerType, TargetingMode } from "../game/types";
import { TOWER_DEFINITIONS, TOWER_SPECIALIZATIONS } from "../game/constants";
import { SFX } from "../game/audio";
import type { Placement } from "./GameCanvas";
interface TowerShopProps {
  state: GameEngineState;
  engine: GameEngine;
  placement: React.RefObject<Placement | null>;
}

const TOWER_CATEGORIES: Array<{
  label: string;

  towers: TowerType[];
}> = [
  {
    label: "Ranged",
    towers: [
      "archer",
      "mage",
      "cannon",
      "frost",
      "lightning",
      "poison",
      "ballista",
    ],
  },
  {
    label: "Barracks",
    towers: [
      "infantry",
      "archer_barracks",
      "pikeman_barracks",
      "hero",
      "paladin_shrine",
    ],
  },
  {
    label: "Summons",
    towers: ["beastmaster", "necromancer"],
  },
  {
    label: "Siege",
    towers: ["catapult", "tesla"],
  },
];

const TOWER_HOTKEY_MAP: Partial<Record<TowerType, string>> = {
  archer: "1",
  mage: "2",
  cannon: "3",
  frost: "4",
  lightning: "5",
  poison: "6",
  ballista: "7",
  infantry: "8",
  archer_barracks: "9",
  pikeman_barracks: "0",
  hero: "Q",
  paladin_shrine: "W",
  beastmaster: "E",
  necromancer: "R",
  catapult: "T",
  tesla: "Y",
};

const types = TOWER_CATEGORIES.flatMap(c => c.towers);
const icons = ["bow", "shield", "summon", "siege"];
const powers = {
  lightningStorm: ["storm", "Storm"],
  freezeWave: ["freeze", "Freeze"],
  goldRush: ["treasure", "Gold"],
} as const;
const names = [
  "Archer",
  "Mage",
  "Cannon",
  "Frost",
  "Storm",
  "Poison",
  "Ballista",
  "Infantry",
  "Rangers",
  "Pikemen",
  "Hero",
  "Paladin",
  "Beasts",
  "Undead",
  "Catapult",
  "Tesla",
];
function art(type: TowerType) {
  const i = types.indexOf(type);
  return {
    backgroundPosition:
      ((i % 4) * 100) / 3 + "% " + (Math.floor(i / 4) * 100) / 3 + "%",
  };
}
export default function TowerShop({
  state,
  engine,
  placement,
}: TowerShopProps) {
  const [tab, setTab] = useState(0);
  const [hover, setHover] = useState<TowerType | null>(null);
  const [hint, setHint] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    x: number;
    y: number;
    active: boolean;
    id: number;
  } | null>(null);
  const tower = state.towers.find(t => t.id === state.selectedTowerId);
  const selected = state.selectedTowerType;
  useEffect(() => {
    if (selected)
      setTab(TOWER_CATEGORIES.findIndex(c => c.towers.includes(selected)));
  }, [selected]);
  function cancel() {
    setHover(null);
    if (!drag.current) return;
    if (drag.current.active) engine.selectTowerType(null);
    drag.current = null;
    placement.current?.clear();
    if (ghost.current) ghost.current.hidden = true;
  }
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") cancel();
    };
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", escape);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [engine]);
  function select(type: TowerType) {
    if (state.stats.gold < TOWER_DEFINITIONS[type].cost) return;
    engine.selectTowerType(selected === type ? null : type);
  }
  useEffect(() => {
    if (state.gameState !== "playing") cancel();
  }, [state.gameState]);
  return (
    <footer className="arsenal" inert={state.gameState !== "playing"}>
      {hover && !selected && !tower && !hint && !state.siegeCast && (
        <div role="tooltip" className="tower-tip">
          <strong>{TOWER_DEFINITIONS[hover].name}</strong>
          <span>{TOWER_DEFINITIONS[hover].description}</span>
          <b>
            {TOWER_DEFINITIONS[hover].isAirCapable?"Air + ground":"Ground"} · {TOWER_DEFINITIONS[hover].damage} DMG ·{" "}
            {TOWER_DEFINITIONS[hover].range} range
            {state.stats.gold < TOWER_DEFINITIONS[hover].cost
              ? " · Need " + (TOWER_DEFINITIONS[hover].cost - state.stats.gold) + " more gold"
              : ""}
          </b>
        </div>
      )}
      <div className="drag-sprite tower-art" hidden ref={ghost} />
      {hint && (
        <div className="build-hint" role="status">
          {hint}
        </div>
      )}
      {!hint && selected && !drag.current?.active && (
        <button
          className="build-hint"
          onClick={() => engine.selectTowerType(null)}
        >
          Place {TOWER_DEFINITIONS[selected].name} on glowing rune pads · Cancel{" "}
          <X size={16} />
        </button>
      )}
      {!hint &&
        !hover &&
        !selected &&
        !tower && !state.command &&
        state.activeSynergies.length > 0 && (
          <div className="build-hint synergy-hint">
            {state.activeSynergies.map(s => (
              <span key={s.name} title={s.description}>
                {s.name}
              </span>
            ))}
          </div>
        )}
      {tower ? (
        <section className="inspector">
          <div className="tower-art" style={art(tower.type)} />
          <div>
            <strong>
              {tower.name} · Lv {tower.level}
            </strong>
            <small>
              {tower.spawnsUnits?`${tower.maxUnits} troops · ${tower.range.toFixed(1)} rally range`:`${tower.damage} DMG · ${tower.range.toFixed(1)} RNG · ${tower.fireRate.toFixed(1)} SPD`}
              {tower.powerBonus > 0 ? "· +25% power" : ""}
            </small>
          </div>
          {tower.spawnsUnits?<button className="upgrade" onClick={()=>engine.command(tower.id)}>Rally</button>:<label>
            Target{" "}
            <select
              value={tower.targetingMode}
              onChange={e =>
                engine.setTargetingMode(
                  tower.id,
                  e.target.value as TargetingMode
                )
              }
            >
              {["first", "last", "strongest", "weakest", "fastest"].map(m => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>}
          {tower.level < 3 ? (
            <button
              className="upgrade"
              disabled={state.stats.gold < tower.upgradeCost}
              onClick={() => {
                if (engine.upgradeTower(tower.id)) SFX.towerUpgrade();
              }}
            >
              Upgrade · {tower.upgradeCost}
            </button>
          ) : (
            !tower.specialization &&
            TOWER_SPECIALIZATIONS[tower.type]?.map(spec => (
              <button
                key={spec.id}
                title={spec.description}
                disabled={state.stats.gold < spec.cost}
                onClick={() => engine.specializeTower(tower.id, spec.id)}
              >
                {spec.name} · {spec.cost}
              </button>
            ))
          )}
          <button
            onClick={() => {
              engine.sellTower(tower.id);
              SFX.towerSell();
            }}
          >
            Sell · {tower.sellValue}
          </button>
          <button
            aria-label="Close tower details"
            onClick={() => engine.selectTower(null)}
          >
            <X size={18} />
          </button>
        </section>
      ) : (
        <section className="blueprints">
          <nav>
            {TOWER_CATEGORIES.map((c, i) => {
              const icon = icons[i];
              return (
                <button
                  key={c.label}
                  aria-pressed={tab === i}
                  onClick={() => {
                    setHover(null);
                    engine.selectTowerType(null);
                    setTab(i);
                  }}
                >
                  <img
                    width="24"
                    height="24"
                    src={"/art/" + icon + ".svg"}
                    alt=""
                  />
                  {c.label}
                </button>
              );
            })}
          </nav>
          <div className="deck">
            {TOWER_CATEGORIES[tab].towers.map(type => {
              const d = TOWER_DEFINITIONS[type],
                affordable = state.stats.gold >= d.cost;
              return (
                <button
                  key={type}
                  aria-label={d.name + " · " + d.cost + " gold"}
                  onPointerEnter={e => {
                    if (e.pointerType === "mouse" && !drag.current)
                      setHover(type);
                  }}
                  onPointerLeave={() => setHover(null)}
                  aria-pressed={selected === type}
                  aria-disabled={!affordable}
                  onPointerDown={e => {
                    if (e.button !== 0 || drag.current || !affordable) return;
                    setHover(null);
                    e.currentTarget.setPointerCapture(e.pointerId);
                    drag.current = {
                      x: e.clientX,
                      y: e.clientY,
                      id: e.pointerId,
                      active: false,
                    };
                  }}
                  onPointerMove={e => {
                    const press = drag.current;
                    if (!press || press.id !== e.pointerId) return;
                    if (!press.active) {
                      if (
                        Math.hypot(e.clientX - press.x, e.clientY - press.y) < 7
                      )
                        return;
                      press.active = true;
                      engine.selectTowerType(type);
                    }
                    const img = ghost.current!;
                    img.hidden =
                      placement.current?.move(e.clientX, e.clientY) ?? false;
                    Object.assign(img.style, art(type), {
                      left: e.clientX + "px",
                      top: e.clientY + "px",
                    });
                  }}
                  onPointerUp={e => {
                    const press = drag.current;
                    if (!press || press.id !== e.pointerId) return;
                    if (!press.active) {
                      drag.current = null;
                      if (affordable) select(type);
                      return;
                    }
                    const placed = placement.current?.drop(
                      e.clientX,
                      e.clientY,
                      type
                    );
                    cancel();
                    if (!placed) {
                      setHint("Place on glowing rune pads");
                      if (timer.current) clearTimeout(timer.current);
                      timer.current = setTimeout(() => setHint(""), 1500);
                    }
                  }}
                  onLostPointerCapture={cancel}
                  onPointerCancel={cancel}
                  onClick={e => {
                    if (e.detail === 0 && affordable) select(type);
                  }}
                >
                  <kbd>{TOWER_HOTKEY_MAP[type]}</kbd>
                  <span className="tower-art" style={art(type)} />
                  <span>{names[types.indexOf(type)]}{d.isAirCapable&&state.nextWavePreview.some(g=>g.type==="flyer")&&<sup title="Hits flying enemies"> ✦</sup>}</span>
                  <b>
                    <img src="/art/gold.svg" width="16" height="16" alt="" />
                    {d.cost}
                  </b>
                </button>
              );
            })}
          </div>
        </section>
      )}
      <section className="powers">
        <strong>Abilities</strong>
        <div>
          {state.abilities.map(a => {
            const [artName, label] = powers[a.type],
              ready = !a.active && a.currentCooldown <= 0;
            const fraction = a.active
              ? a.activeTimer / a.duration
              : 1 - a.currentCooldown / a.cooldown;
            return (
              <button
                key={a.type}
                className={a.type}
                title={a.description}
                disabled={!ready}
                onClick={() => engine.activateAbility(a.type)}
              >
                <span>
                  <img
                    src={"/art/" + artName + ".svg"}
                    width="64"
                    height="64"
                    alt=""
                  />
                </span>
                {label}
                <div className="track">
                  <i
                    style={{
                      width: Math.max(0, Math.min(100, fraction * 100)) + "%",
                    }}
                  />
                </div>
                <small>
                  {a.active
                    ? "Active"
                    : ready
                      ? "Ready"
                      : Math.ceil(a.currentCooldown / 1000) + "s"}
                </small>
              </button>
            );
          })}
        </div>
      </section>
    </footer>
  );
}
