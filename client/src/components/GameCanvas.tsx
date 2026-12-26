import { gateImpact, bossInfo, bossPhase } from "../game/bosses";
// ============================================================
// Fantasy Tower Defense — Game Canvas Component
// Design: Painterly Storybook Fantasy
// ============================================================

import { BellRing } from "lucide-react";
import { enlist, watch, rebuild, village } from "../game/watch";
import { createWorld } from "../game/world3d";
import {
  useImperativeHandle,
  useState,
  useEffect,
  useRef,
  useCallback,
} from "react";
import type { GameEngine } from "../game/engine";
import type { GameEngineState } from "../game/engine";
import { renderGame } from "../game/renderer";
import {
  CELL_SIZE,
  GRID_COLS,
  GRID_ROWS,
  TOWER_DEFINITIONS,
  ENEMY_DEFINITIONS,
} from "../game/constants";
import { SFX, siegeEngine } from "../game/audio";
import type { Enemy } from "../game/types";

import type { TowerType } from "../game/types";
export interface Placement {
  move(x: number, y: number): boolean;
  drop(x: number, y: number, type: TowerType): boolean;
  clear(): void;
}
interface GameCanvasProps {
  placement: React.RefObject<Placement | null>;
  engine: GameEngine;
  state: GameEngineState;
}

export default function GameCanvas({
  engine,
  state,
  placement,
}: GameCanvasProps) {
  const beacon = useRef<HTMLButtonElement>(null);
  const [council, setCouncil] = useState(false);
  const ally = watch(state);
  const boss = state.enemies.find(
    e => e.isBoss && e.alive && !e.dying && !e.reached
  );
  const project = ally && village[ally.level];
  useEffect(() => {
    setCouncil(false);
  }, [
    state.gameState,
    state.stats.wave,
    state.selectedTowerType,
    state.rewards.length,
  ]);
  const sceneRef = useRef<HTMLCanvasElement>(null);
  const world = useRef<ReturnType<typeof createWorld>>(null);
  const [fallback, setFallback] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [blocked, setBlocked] = useState(false);
  const hoverCellRef = useRef<{ col: number; row: number } | null>(null);
  const hoverPosRef = useRef<{ x: number; y: number } | null>(null);
  const invalidCellRef = useRef<{
    col: number;
    row: number;
    until: number;
  } | null>(null);

  useEffect(() => {
    if (state.gameState !== "playing" || typeof AudioContext === "undefined")
      return;
    const motor = siegeEngine();
    const refresh = () =>
      motor.speed(
        document.hidden || engine.getState().rewards.length
          ? 0
          : engine.getState().siegeCast
            ? 1
            : engine.getState().speedMultiplier
      );
    refresh();
    const id = setInterval(refresh, 120);
    return () => {
      clearInterval(id);
      motor.stop();
    };
  }, [state.gameState, engine]);
  const canvasWidth = GRID_COLS * CELL_SIZE;
  const canvasHeight = GRID_ROWS * CELL_SIZE;

  useEffect(() => {
    if (!canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const view = (world.current = createWorld(sceneRef.current!));
    setFallback(!view);
    const stage = canvas.parentElement!.parentElement!;
    function wheel(e: WheelEvent) {
      if (!view) return;
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      const unit = canvasWidth / r.width;
      const pan =
        !e.ctrlKey && (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey);
      view.gesture(
        (e.clientX - r.left) * unit,
        (e.clientY - r.top) * unit,
        pan ? -e.deltaX * unit : 0,
        pan ? -e.deltaY * unit : 0,
        pan
          ? 1
          : Math.exp(
              Math.max(
                -0.25,
                Math.min(
                  0.25,
                  -e.deltaY * (e.deltaMode ? 0.05 : e.ctrlKey ? 0.009 : 0.0018)
                )
              )
            )
      );
      hoverCellRef.current = null;
    }
    function steer(e: KeyboardEvent) {
      if (
        !view ||
        engine.getState().gameState !== "playing" ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target instanceof HTMLElement &&
          e.target.closest("input,select,textarea,[contenteditable]"))
      )
        return;
      const key = e.key.toLowerCase();
      if (engine.getState().rewards.length) return;
      if (key === "home") view.reset();
      else if (["z", "x", "c", "v"].includes(key)) {
        if (!e.repeat) view.zone(engine.getState(), key);
      } else if (["+", "=", "-"].includes(key))
        view.gesture(
          canvasWidth / 2,
          canvasHeight / 2,
          0,
          0,
          key === "-" ? 1 / 1.12 : 1.12
        );
      else if (key === "f") {
        if (!e.repeat) view.flip();
      } else if (key.startsWith("arrow")) {
        const dx = key === "arrowleft" ? -1 : key === "arrowright" ? 1 : 0;
        const dy = key === "arrowup" ? -1 : key === "arrowdown" ? 1 : 0;
        view.gesture(
          canvasWidth / 2,
          canvasHeight / 2,
          e.shiftKey ? dx * 30 : 0,
          e.shiftKey ? dy * 30 : 0,
          1,
          e.shiftKey ? 0 : dx * 6,
          e.shiftKey ? 0 : -dy * 4
        );
      } else return;
      e.preventDefault();
      hoverCellRef.current = null;
      hoverPosRef.current = null;
    }
    window.addEventListener("keydown", steer);
    stage.addEventListener("wheel", wheel, { passive: false });
    engine.setRenderCallback((engineState, dt) => {
      if (!canvas || !ctx) return;
      if (engineState.gameState === "menu") return;

      // Clear canvas
      ctx.clearRect(0, 0, canvasWidth, canvasHeight);

      const cell = hoverCellRef.current;
      const def =
        engineState.selectedTowerType &&
        TOWER_DEFINITIONS[engineState.selectedTowerType];
      const canPlace = !!(
        cell &&
        def &&
        engineState.gameState === "playing" &&
        engineState.stats.gold >= def.cost &&
        engine.canPlaceTower(cell.col, cell.row)
      );
      if (view)
        view.render(
          engineState,
          dt,
          ctx,
          cell && def ? { ...cell, valid: canPlace } : undefined
        );
      else renderGame(ctx, engineState, dt);
      if (!view && cell && def) {
        const { col, row } = cell;
        ctx.save();

        drawPlacementPreview(ctx, col, row, canPlace, def?.range ?? 0);
        ctx.restore();
      }
      if (view && engineState.selectedTowerType && engineState.gameState === "playing") {
        ctx.save();
        const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 180);
        for (let row = 0; row < GRID_ROWS; row++) {
          for (let col = 0; col < GRID_COLS; col++) {
            if (!engine.canPlaceTower(col, row)) continue;
            const cx = (col + 0.5) * CELL_SIZE;
            const cy = (row + 0.5) * CELL_SIZE;
            const p = view.project(cx, cy, 0.07);
            const edge = view.project(cx + CELL_SIZE * 0.4, cy, 0.07);
            const r = Math.max(8, Math.hypot(edge.x - p.x, edge.y - p.y));
            const power = engineState.powerSpots.has(col + "," + row);
            ctx.beginPath();
            ctx.ellipse(p.x, p.y, r, r * 0.56, 0, 0, Math.PI * 2);
            ctx.fillStyle = power
              ? "rgba(92, 255, 236," + (0.3 + 0.22 * pulse) + ")"
              : "rgba(196, 255, 132," + (0.24 + 0.2 * pulse) + ")";
            ctx.fill();
            ctx.strokeStyle = power ? "#86fff4" : "#e4ff9d";
            ctx.lineWidth = power ? 2.6 : 2;
            ctx.stroke();
          }
        }
        const invalid = invalidCellRef.current;
        if (invalid && invalid.until > performance.now()) {
          const cx = (invalid.col + 0.5) * CELL_SIZE;
          const cy = (invalid.row + 0.5) * CELL_SIZE;
          const p = view.project(cx, cy, 0.08);
          const edge = view.project(cx + CELL_SIZE * 0.42, cy, 0.08);
          const r = Math.max(10, Math.hypot(edge.x - p.x, edge.y - p.y));
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, r, r * 0.56, 0, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255, 86, 86, 0.42)";
          ctx.fill();
          ctx.strokeStyle = "#ff6b6b";
          ctx.lineWidth = 3;
          ctx.stroke();
        } else if (invalid) invalidCellRef.current = null;
        ctx.restore();
      }

      if (view && beacon.current) {
        const p = view.project(-3.8 * CELL_SIZE, 11.6 * CELL_SIZE, 2.3);
        const el = beacon.current;
        const x = p.x / canvasWidth,
          y = p.y / canvasHeight;
        el.style.visibility =
          x < -0.65 || x > 1.65 || y < -0.6 || y > 1.6 ? "hidden" : "visible";
        el.style.left =
          "clamp(calc(50% - 50cqw + 26px)," +
          x * 100 +
          "%,calc(50% + 50cqw - 26px))";
        el.style.top =
          "clamp(calc(50% - 50cqh + 44px)," +
          y * 100 +
          "%,calc(50% + 50cqh - 18px))";
      }
      const command = engineState.command;
      if (view && command) {
        const tower = engineState.towers.find(t => t.id === command);
        ctx.save();
        if (tower) {
          ctx.beginPath();
          for (let i = 0; i <= 80; i++) {
            const a = (i * Math.PI) / 40,
              r = tower.range * CELL_SIZE;
            const p = view.project(
              tower.x + r * Math.cos(a),
              tower.y + r * Math.sin(a),
              0.07
            );
            ctx.lineTo(p.x, p.y);
          }
          ctx.fillStyle = "#fff4a219";
          ctx.strokeStyle = "#fff1a4";
          ctx.lineWidth = 3;
          ctx.fill();
          ctx.stroke();
        }
        if (cell) {
          const p = view.project(
            (cell.col + 0.5) * CELL_SIZE,
            (cell.row + 0.5) * CELL_SIZE,
            0.08
          );
          ctx.strokeStyle = "#fff5a3";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, 20, 12, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
      // Draw enemy hover tooltip
      if (hoverPosRef.current && !engineState.selectedTowerType) {
        const hovered = findHoveredEnemy(
          engineState.enemies,
          hoverPosRef.current.x,
          hoverPosRef.current.y
        );
        if (hovered) {
          drawEnemyTooltip(
            ctx,
            view
              ? { ...hovered, ...view.project(hovered.x, hovered.y, 0.5) }
              : hovered,
            canvasWidth,
            canvasHeight
          );
        }
      }
    });
    const cancelSetup=engine.preparing && view ? view.prepare(engine.getState(),ctx,()=>engine.beginPreparedBattle()):undefined;
    if(!view)engine.beginPreparedBattle();
    return () => {
      cancelSetup?.();
      window.removeEventListener("keydown", steer);
      stage.removeEventListener("wheel", wheel);
      engine.setRenderCallback(() => {});
      view?.dispose();
      world.current = null;
    };
  }, [engine, canvasWidth, canvasHeight]);

  const getCellFromEvent = useCallback(
    (e: { clientX: number; clientY: number }, allowOverhang = false) => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const bounds =
        canvas.parentElement!.parentElement!.getBoundingClientRect();
      if (
        e.clientX < bounds.left ||
        e.clientX >= bounds.right ||
        e.clientY < bounds.top ||
        e.clientY >= bounds.bottom
      )
        return null;
      const scaleX = canvasWidth / rect.width;
      const scaleY = canvasHeight / rect.height;
      const sx = (e.clientX - rect.left) * scaleX,
        sy = (e.clientY - rect.top) * scaleY;
      const { x, y } = world.current?.pick(sx, sy) ?? { x: sx, y: sy };
      const col = Math.floor(x / CELL_SIZE);
      const row = Math.floor(y / CELL_SIZE);
      if (
        !allowOverhang &&
        (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS)
      )
        return null;
      return { col, row, x, y, sx, sy };
    },
    [canvasWidth, canvasHeight]
  );

  const handleClick = useCallback(
    (e: { clientX: number; clientY: number }) => {
      if (state.gameState !== "playing") return;
      const cell = getCellFromEvent(
        e,
        !state.selectedTowerType && !engine.getState().command
      );
      if (!cell) return;

      if (engine.getState().command) {
        engine.moveGuard(cell.x, cell.y);
        handleMouseLeave();
        return;
      }
      if (state.selectedTowerType) {
        const placed = engine.placeTower(
          cell.col,
          cell.row,
          state.selectedTowerType
        );
        if (placed) {
          SFX.towerPlace();
          engine.selectTowerType(null);
          handleMouseLeave();
          setBlocked(false);
          invalidCellRef.current = null;
        } else {
          setBlocked(true);
          invalidCellRef.current = {
            col: cell.col,
            row: cell.row,
            until: performance.now() + 1200,
          };
        }
      } else {
        const view = world.current;
        const live = engine.getState();
        if (engine.awakenRune(cell.col, cell.row)) return;
        // Project the full height and width so close-ups and silhouettes beyond the board stay selectable.
        const hitDistance = (
          x: number,
          y: number,
          base: number,
          height: number,
          width: number,
          min: number
        ) => {
          if (!view) return Infinity;
          const a = view.project(x, y, base),
            b = view.project(x, y, base + height);
          const dx = b.x - a.x,
            dy = b.y - a.y;
          const t = Math.min(
            1,
            Math.max(
              0,
              ((cell.sx - a.x) * dx + (cell.sy - a.y) * dy) /
                (dx * dx + dy * dy || 1)
            )
          );
          const edge = view.project(x + CELL_SIZE * width, y, base);
          const side = view.project(x, y + CELL_SIZE * width, base);
          const radius = Math.max(min, Math.hypot(edge.x - a.x, side.x - a.x));
          const d = Math.hypot(cell.sx - a.x - t * dx, cell.sy - a.y - t * dy);
          return d <= radius ? d : Infinity;
        };
        if (view) {
          let nearest: string | null = null;
          let best = Infinity;
          for (const enemy of live.enemies) {
            if (
              !enemy.alive ||
              enemy.dying ||
              enemy.reached ||
              enemy.isTunneling
            )
              continue;
            const d = hitDistance(
              enemy.x,
              enemy.y,
              enemy.isFlying ? 0.55 : 0.08,
              enemy.isBoss ? 1.65 : 0.53,
              enemy.isBoss ? 0.84 : 0.29,
              enemy.isBoss ? 40 : 18
            );
            if (d < best) {
              best = d;
              nearest = enemy.id;
            }
          }
          const hero = live.alliedUnits.find(
            a => a.id === "captain" && a.alive
          );
          if (hero && hitDistance(hero.x, hero.y, 0, 1, 0.34, 18) < best) {
            engine.command("royal-guard");
            return;
          }
          if (nearest) {
            engine.selectTower(null);
            hit.current = nearest;
            engine.prioritize(nearest);
            return;
          }
        }
        const tower =
          state.towers.find(t => t.col === cell.col && t.row === cell.row) ??
          (view &&
            state.towers.find(t => {
              return Number.isFinite(
                hitDistance(t.x, t.y, 0.1, 1.45, 0.45, 20)
              );
            }));
        if (tower) {
          engine.selectTower(
            tower.id === state.selectedTowerId ? null : tower.id
          );
        } else {
          engine.selectTower(null);
        }
      }
    },
    [
      engine,
      state.gameState,
      state.selectedTowerType,
      state.selectedTowerId,
      state.towers,
      getCellFromEvent,
    ]
  );

  const handleMouseMove = useCallback(
    (e: { clientX: number; clientY: number }) => {
      const cell = getCellFromEvent(e);
      hoverCellRef.current = cell ? { col: cell.col, row: cell.row } : null;
      hoverPosRef.current = cell ? { x: cell.x, y: cell.y } : null;
    },
    [getCellFromEvent]
  );

  const handleMouseLeave = useCallback(() => {
    hoverCellRef.current = null;
    hoverPosRef.current = null;
  }, []);

  useImperativeHandle(
    placement,
    () => ({
      move(clientX, clientY) {
        hoverCellRef.current = getCellFromEvent({ clientX, clientY });
        return !!(world.current && hoverCellRef.current);
      },
      drop(clientX, clientY, type) {
        const cell = getCellFromEvent({ clientX, clientY });
        if (!cell || engine.getState().gameState !== "playing") return false;
        if (!engine.placeTower(cell.col, cell.row, type)) {
          invalidCellRef.current = {
            col: cell.col,
            row: cell.row,
            until: performance.now() + 1200,
          };
          return false;
        }
        SFX.towerPlace();
        invalidCellRef.current = null;
        return true;
      },
      clear: handleMouseLeave,
    }),
    [engine, handleMouseLeave, getCellFromEvent]
  );

  useEffect(() => {
    if (!blocked) return;
    const timer = setTimeout(() => setBlocked(false), 1200);
    return () => clearTimeout(timer);
  }, [blocked]);
  const cursor =
    state.selectedTowerType || state.command ? "crosshair" : "grab";
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(false);
  const pressedAt = useRef(0);
  const hit = useRef<string | null>(null);
  const lastTap = useRef({ x: 0, y: 0, t: -1000 });
  function move(e: React.PointerEvent<HTMLDivElement>) {
    const points = fingers.current,
      old = points.get(e.pointerId);
    if (!old) {
      if (!points.size) handleMouseMove(e);
      return;
    }
    const dx = e.clientX - old.x,
      dy = e.clientY - old.y;
    if (!moved.current && Math.hypot(dx, dy) < 5) return;
    moved.current = true;
    handleMouseLeave();
    const r = canvasRef.current!.getBoundingClientRect(),
      unit = canvasWidth / r.width;
    const other = Array.from(points.values()).find(p => p !== old);
    const view = world.current;
    if (other) {
      const ax = old.x - other.x,
        ay = old.y - other.y,
        bx = ax + dx,
        by = ay + dy;
      const factor =
        Math.max(12, Math.hypot(bx, by)) / Math.max(12, Math.hypot(ax, ay));
      const twist =
        (Math.atan2(ax * by - ay * bx, ax * bx + ay * by) * 180) / Math.PI;
      view?.gesture(
        (other.x + bx / 2 - r.left) * unit,
        (other.y + by / 2 - r.top) * unit,
        (dx * unit) / 2,
        (dy * unit) / 2,
        factor,
        twist
      );
    } else if (e.buttons !== 2 && !e.shiftKey)
      view?.gesture(
        canvasWidth / 2,
        canvasHeight / 2,
        0,
        0,
        1,
        (dx * 360) / e.currentTarget.clientWidth,
        (-dy * 100) / e.currentTarget.clientHeight
      );
    else
      view?.gesture(
        (e.clientX - r.left) * unit,
        (e.clientY - r.top) * unit,
        dx * unit,
        dy * unit
      );
    old.x = e.clientX;
    old.y = e.clientY;
  }

  return (
    <div
      onContextMenu={e => e.preventDefault()}
      onPointerDown={e => {
        world.current?.takeControl();
        pressedAt.current = performance.now();
        if (!fingers.current.size) moved.current = e.button !== 0;
        else moved.current = true;
        fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={move}
      onPointerLeave={handleMouseLeave}
      onPointerCancel={e => {
        fingers.current.delete(e.pointerId);
        handleMouseLeave();
      }}
      onLostPointerCapture={e => fingers.current.delete(e.pointerId)}
      onPointerUp={e => {
        if (!fingers.current.delete(e.pointerId) || moved.current) return;
        if (engine.getState().command) {
          lastTap.current.t = -1000;
          handleClick(e);
          return;
        }
        if (
          !state.selectedTowerType &&
          performance.now() - pressedAt.current >= 400
        ) {
          const cell = getCellFromEvent(e);
          const view = world.current;
          const tower =
            cell &&
            engine.getState().towers.find(t => {
              if (t.col === cell.col && t.row === cell.row) return true;
              if (!view) return false;
              const a = view.project(t.x, t.y, 0),
                b = view.project(t.x, t.y, 1.55);
              const dx = b.x - a.x,
                dy = b.y - a.y;
              const u = Math.max(
                0,
                Math.min(
                  1,
                  ((cell.sx - a.x) * dx + (cell.sy - a.y) * dy) /
                    (dx * dx + dy * dy || 1)
                )
              );
              return (
                Math.hypot(cell.sx - a.x - u * dx, cell.sy - a.y - u * dy) < 18
              );
            });
          if (
            cell &&
            (tower
              ? engine.boostTower(tower.id)
              : engine.placeWard(cell.col, cell.row))
          ) {
            lastTap.current.t = -1000;
            return;
          }
        }
        const prev = lastTap.current,
          t = performance.now();
        if (
          !state.selectedTowerType &&
          t - prev.t < 380 &&
          Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 18
        ) {
          const view = world.current,
            cell = getCellFromEvent(e);
          const live = engine.getState();
          engine.selectTower(null);
          if (
            view &&
            hit.current &&
            live.enemies.some(a => a.id === hit.current && a.alive && !a.dying)
          ) {
            if (live.priorityId !== hit.current) engine.prioritize(hit.current);
            view.zone(live, "v");
          } else if (view && cell) view.landmark(live, cell.x, cell.y);
          else view?.reset();
          lastTap.current.t = -1000;
          return;
        }
        hit.current = null;
        lastTap.current = {
          x: e.clientX,
          y: e.clientY,
          t: state.selectedTowerType ? -1000 : t,
        };
        handleClick(e);
      }}
      style={{
        touchAction: "none",
        cursor,
        width: "100%",
        height: "100%",
        display: "grid",
        placeItems: "center",
        containerType: "size",
        background: "transparent",
        position: "relative",
      }}
    >
      {boss &&
        !fallback &&
        state.gameState === "playing" &&
        !state.rewards.length && (
          <button
            className="boss-sigil"
            title="Follow boss · Tap again for overview"
            onPointerDown={e => e.stopPropagation()}
            onPointerUp={e => e.stopPropagation()}
            onClick={() => world.current?.focusBoss(engine.getState(), boss.id)}
          >
            <strong>
              {bossInfo(boss.type)?.name} ·{" "}
              {Math.ceil((boss.hp / boss.maxHp) * 100)}%
            </strong>
            <span>
              <i
                style={{
                  transform:
                    "scaleX(" + Math.min(1, boss.hp / boss.maxHp) + ")",
                }}
              />
            </span>
            {boss.frozen?"Frozen":bossPhase(boss)} · {gateImpact(boss)>=state.stats.lives?"Lethal breach":"Gate −"+gateImpact(boss)}
          </button>
        )}
      <div
        style={{
          width: "min(100cqw,150cqh)",
          marginBottom: 0,
          aspectRatio: "3/2",
          position: "relative",
          overflow: "visible",
          borderRadius: 12,
        }}
      >
        <canvas
          ref={sceneRef}
          data-field=""
          aria-hidden
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            transform: "translate(-50%,-50%)",
            width: "100cqw",
            height: "calc(100cqh + 460px)",
            maxWidth: "none",
            pointerEvents: "none",
          }}
        />
        <canvas
          ref={canvasRef}
          width={canvasWidth}
          height={canvasHeight}
          aria-label="Battlefield"
          aria-description="Drag to orbit, Shift-drag to pan, scroll to zoom, Z entrance, X center, C palace, V follow, F reverse, Home reset."
          style={{
            cursor,
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            touchAction: "none",
          }}
        />
        {blocked && state.selectedTowerType && (
          <span role="status" className="placement-error">
            {state.stats.gold < TOWER_DEFINITIONS[state.selectedTowerType].cost
              ? "Not enough gold"
              : "Place on glowing rune pads"}
          </span>
        )}
        {!fallback &&
          !state.trial &&
          state.gameState === "playing" &&
          !state.selectedTowerType &&
          !state.selectedTowerId &&
          !state.command &&
          !state.rewards.length &&
          !state.siegeCast && (
            <>
              <button
                ref={beacon}
                className="west-bell"
                aria-expanded={council}
                aria-label="West Bell outpost"
                title="West Bell · Meet Mara"
                onPointerDown={e => e.stopPropagation()}
                onPointerUp={e => e.stopPropagation()}
                onClick={() => setCouncil(!council)}
              >
                <BellRing size={18} />
                {project && state.stats.gold >= project.cost && (
                  <i className="watch-ready" />
                )}
                {!ally && !state.stats.wave && <small>West Bell</small>}
              </button>
              {council && (
                <section
                  className="west-council"
                  onPointerDown={e => e.stopPropagation()}
                  onPointerUp={e => e.stopPropagation()}
                  aria-label="West Bell"
                >
                  <button
                    className="dismiss"
                    aria-label="Close outpost"
                    onClick={() => setCouncil(false)}
                  >
                    ×
                  </button>
                  <strong>Mara · Keeper of the West Bell</strong>
                  {ally ? (
                    <p>
                      {ally.pact === "ferry"
                        ? "The ferry runs again. Our merchants bring 12 gold each wave."
                        : "My sisters keep watch. Each wave cuts 8 seconds from spell cooldowns."}
                    </p>
                  ) : (
                    <>
                      <p>
                        Calderon sank our village. Give me 70 gold and I can
                        save one crew.
                      </p>
                      {(["ferry", "bell"] as const).map(pact => (
                        <button
                          key={pact}
                          disabled={state.stats.gold < 70}
                          onClick={() => {
                            if (enlist(engine.getState(), pact)) {
                              engine.selectTower(null);
                              setCouncil(false);
                            }
                          }}
                        >
                          {pact === "ferry"
                            ? "Ferry crew · +12 gold each wave"
                            : "Bell ringers · −8s cooldown each wave"}
                        </button>
                      ))}
                    </>
                  )}
                  {ally &&
                    (project ? (
                      <button
                        disabled={state.stats.gold < project.cost}
                        onClick={() => {
                          if (rebuild(engine.getState()))
                            engine.selectTower(null);
                        }}
                      >
                        {project.name} · {project.cost} gold
                        <br />
                        {project.benefit}
                      </button>
                    ) : (
                      <p>
                        The village stands again. The bell will sound before
                        each campaign boss.
                      </p>
                    ))}
                </section>
              )}
            </>
          )}
        {fallback ? (
          <span
            style={{
              position: "absolute",
              bottom: 4,
              left: 10,
              color: "white",
            }}
          >
            2D mode · WebGL 2 unavailable
          </span>
        ) : null}
      </div>
    </div>
  );
}

// ── Enemy hover tooltip ──────────────────────────────

function findHoveredEnemy(
  enemies: Enemy[],
  mx: number,
  my: number
): Enemy | null {
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (!e.alive || e.dying) continue;
    const dx = e.x - mx;
    const dy = e.y - my;
    if (Math.sqrt(dx * dx + dy * dy) < e.size + 8) {
      return e;
    }
  }
  return null;
}

function drawEnemyTooltip(
  ctx: CanvasRenderingContext2D,
  enemy: Enemy,
  canvasW: number,
  _canvasH: number
) {
  const def = ENEMY_DEFINITIONS[enemy.type];
  if (!def) return;

  const tooltipW = 170;
  const tooltipH = 70;
  let tx = enemy.x + enemy.size + 12;
  let ty = enemy.y - tooltipH / 2;

  // Keep tooltip on screen
  if (tx + tooltipW > canvasW) tx = enemy.x - enemy.size - tooltipW - 12;
  if (ty < 4) ty = 4;

  ctx.save();

  // Background
  ctx.fillStyle = "rgba(13,7,2,0.92)";
  ctx.strokeStyle = "#78350f";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(tx, ty, tooltipW, tooltipH, 6);
  ctx.fill();
  ctx.stroke();

  // Name
  ctx.fillStyle = def.color;
  ctx.font = "bold 11px 'Nunito', serif";
  ctx.textAlign = "left";
  ctx.fillText(`${def.emoji} ${def.name}`, tx + 8, ty + 15);

  // HP bar
  const barX = tx + 8;
  const barY = ty + 22;
  const barW = tooltipW - 16;
  const barH = 6;
  ctx.fillStyle = "#333";
  ctx.fillRect(barX, barY, barW, barH);
  const pct = Math.max(0, enemy.hp / enemy.maxHp);
  ctx.fillStyle = pct > 0.5 ? "#4CAF50" : pct > 0.25 ? "#FF9800" : "#F44336";
  ctx.fillRect(barX, barY, barW * pct, barH);
  ctx.fillStyle = "#fde68a";
  ctx.font = "9px serif";
  ctx.fillText(`${Math.round(enemy.hp)} / ${enemy.maxHp} HP`, barX, barY + 14);

  // Type tags
  const tags: string[] = [];
  if (enemy.isFlying) tags.push("Flying");
  if (enemy.isArmored) tags.push("Armored");
  if (enemy.isHealer) tags.push("Healer");
  if (enemy.isBoss) tags.push("BOSS");
  if (enemy.frozen) tags.push("Frozen");
  if (enemy.poisonTimer > 0) tags.push("Poisoned");

  if (tags.length > 0) {
    ctx.fillStyle = "#a78bfa";
    ctx.font = "8px serif";
    ctx.fillText(tags.join(" · "), barX, barY + 26);
  }

  // Speed info
  ctx.fillStyle = "#92400e";
  ctx.font = "8px serif";
  ctx.fillText(
    `SPD: ${enemy.speed.toFixed(1)}  DMG: ${def.damage}`,
    barX,
    barY + 38
  );

  ctx.restore();
}

// ── Placement preview overlay ──────────────────────────────

function drawPlacementPreview(
  ctx: CanvasRenderingContext2D,
  col: number,
  row: number,
  canPlace: boolean,
  range: number
) {
  const x = col * CELL_SIZE;
  const y = row * CELL_SIZE;
  const cx = x + CELL_SIZE / 2;
  const cy = y + CELL_SIZE / 2;
  const pulse = 0.78 + Math.sin(Date.now() / 180) * 0.08;
  const accent = canPlace ? "#c4f08c" : "#ff8a80";
  const fill = canPlace
    ? "rgba(135, 197, 94, 0.18)"
    : "rgba(190, 60, 60, 0.18)";

  ctx.save();
  ctx.globalAlpha = 1;
  const cellGlow = ctx.createRadialGradient(
    cx,
    cy,
    0,
    cx,
    cy,
    CELL_SIZE * 0.75
  );
  cellGlow.addColorStop(0, fill);
  cellGlow.addColorStop(1, "transparent");
  ctx.fillStyle = cellGlow;
  ctx.beginPath();
  ctx.arc(cx, cy, CELL_SIZE * 0.68, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x + 5, y + 5, CELL_SIZE - 10, CELL_SIZE - 10, 12);
  ctx.fill();

  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 6, y + 6, CELL_SIZE - 12, CELL_SIZE - 12);

  ctx.globalAlpha = pulse;
  ctx.beginPath();
  ctx.moveTo(cx, y + 11);
  ctx.lineTo(x + CELL_SIZE - 11, cy);
  ctx.lineTo(cx, y + CELL_SIZE - 11);
  ctx.lineTo(x + 11, cy);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 6);
  ctx.lineTo(cx + 6, cy);
  ctx.lineTo(cx, cy + 6);
  ctx.lineTo(cx - 6, cy);
  ctx.closePath();
  ctx.fill();

  if (canPlace && range > 0) {
    ctx.globalAlpha = 0.14;
    const rangeGlow = ctx.createRadialGradient(
      cx,
      cy,
      range * CELL_SIZE * 0.35,
      cx,
      cy,
      range * CELL_SIZE
    );
    rangeGlow.addColorStop(0, "rgba(196, 240, 140, 0.2)");
    rangeGlow.addColorStop(1, "rgba(196, 240, 140, 0.02)");
    ctx.fillStyle = rangeGlow;
    ctx.beginPath();
    ctx.arc(cx, cy, range * CELL_SIZE, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(cx, cy, range * CELL_SIZE, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}
