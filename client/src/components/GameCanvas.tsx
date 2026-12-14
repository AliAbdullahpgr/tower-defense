// ============================================================
// Fantasy Tower Defense — Game Canvas Component
// Design: Painterly Storybook Fantasy
// ============================================================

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
import { SFX } from "../game/audio";
import type { Enemy } from "../game/types";

import type { TowerType } from "../game/types";
export interface Placement {
  move(x: number, y: number): void;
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
  const sceneRef = useRef<HTMLCanvasElement>(null);
  const world = useRef<ReturnType<typeof createWorld>>(null);
  const [fallback, setFallback] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [blocked, setBlocked] = useState(false);
  const hoverCellRef = useRef<{ col: number; row: number } | null>(null);
  const hoverPosRef = useRef<{ x: number; y: number } | null>(null);

  const canvasWidth = GRID_COLS * CELL_SIZE;
  const canvasHeight = GRID_ROWS * CELL_SIZE;

  useEffect(() => {
    if (!canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const view = (world.current = createWorld(sceneRef.current!));
    setFallback(!view);
    function wheel(e: WheelEvent) {
      if (!view) return;
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      view.change(
        e.deltaY < 0 ? "in" : "out",
        ((e.clientX - r.left) * canvasWidth) / r.width,
        ((e.clientY - r.top) * canvasHeight) / r.height
      );
      hoverCellRef.current = null;
    }
    canvas.addEventListener("wheel", wheel, { passive: false });
    engine.setRenderCallback((engineState, dt) => {
      if (!canvas || !ctx) return;
      if (engineState.gameState === "menu") return;

      // Clear canvas
      ctx.clearRect(0, 0, canvasWidth, canvasHeight);

      // Render game world
      if (view) view.render(engineState, dt, ctx);
      else renderGame(ctx, engineState, dt);

      // Draw placement preview on top
      if (engineState.selectedTowerType && hoverCellRef.current) {
        const { col, row } = hoverCellRef.current;
        const def = TOWER_DEFINITIONS[engineState.selectedTowerType];
        const canPlace =
          engineState.gameState === "playing" &&
          engineState.stats.gold >= def.cost &&
          engine.canPlaceTower(col, row);
        ctx.save();
        if (view) ctx.setTransform(view.ground);
        drawPlacementPreview(ctx, col, row, canPlace, def?.range ?? 0);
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
    return () => {
      canvas.removeEventListener("wheel", wheel);
      engine.setRenderCallback(() => {});
      view?.dispose();
      world.current = null;
    };
  }, [engine, canvasWidth, canvasHeight]);

  const getCellFromEvent = useCallback(
    (e: { clientX: number; clientY: number }) => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (
        e.clientX < rect.left ||
        e.clientX >= rect.right ||
        e.clientY < rect.top ||
        e.clientY >= rect.bottom
      )
        return null;
      const scaleX = canvasWidth / rect.width;
      const scaleY = canvasHeight / rect.height;
      const sx = (e.clientX - rect.left) * scaleX,
        sy = (e.clientY - rect.top) * scaleY;
      const { x, y } = world.current?.pick(sx, sy) ?? { x: sx, y: sy };
      const col = Math.floor(x / CELL_SIZE);
      const row = Math.floor(y / CELL_SIZE);
      if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS)
        return null;
      return { col, row, x, y, sx, sy };
    },
    [canvasWidth, canvasHeight]
  );

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (state.gameState !== "playing") return;
      const cell = getCellFromEvent(e);
      if (!cell) return;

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
        } else setBlocked(true);
      } else {
        const view = world.current;
        const tower =
          state.towers.find(t => t.col === cell.col && t.row === cell.row) ??
          (view &&
            state.towers.find(t => {
              const center = view.project(t.x, t.y, 0.78);
              return Math.hypot(center.x - cell.sx, center.y - cell.sy) < 24;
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
    (e: React.MouseEvent<HTMLCanvasElement>) => {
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
      },
      drop(clientX, clientY, type) {
        const cell = getCellFromEvent({ clientX, clientY });
        if (!cell || engine.getState().gameState !== "playing") return false;
        if (!engine.placeTower(cell.col, cell.row, type)) return false;
        SFX.towerPlace();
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
  const cursor = state.selectedTowerType ? "crosshair" : "pointer";

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "grid",
        placeItems: "center",
        containerType: "size",
        background: "transparent",
        position: "relative",
      }}
    >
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
          aria-hidden
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            transform: "translate(-50%,-50%)",
            width: "100cqw",
            height: "100cqh",
            maxWidth: "none",
            pointerEvents: "none",
          }}
        />
        <canvas
          ref={canvasRef}
          width={canvasWidth}
          height={canvasHeight}
          aria-label="Battlefield"
          onContextMenu={e => e.preventDefault()}
          onPointerMove={e => {
            if (e.buttons === 2) {
              const r = e.currentTarget.getBoundingClientRect();
              world.current?.pan(
                (e.movementX * canvasWidth) / r.width,
                (e.movementY * canvasHeight) / r.height
              );
            }
          }}
          onClick={handleClick}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          style={{
            cursor,
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            touchAction: "manipulation",
          }}
        />
        {blocked && state.selectedTowerType && (
          <span role="status" className="placement-error">
            {state.stats.gold < TOWER_DEFINITIONS[state.selectedTowerType].cost
              ? "Not enough gold"
              : "Choose an empty grass tile"}
          </span>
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
        ) : (
          <div
            className="camera-tools"
            style={{
              position: "absolute",
              bottom: 5,
              left: "50%",
              transform: "translateX(-50%)",
              display: "flex",
              background: "#111a31ee",
              border: "1px solid #d4ba7877",
              borderRadius: 18,
              padding: "2px 7px",
              color: "#ffe5a5",
            }}
          >
            {[
              ["left", "↶", "Rotate left"],
              ["right", "↷", "Rotate right"],
              ["tilt", "Tilt", "Change camera tilt"],
              ["out", "−", "Zoom out"],
              ["in", "+", "Zoom in"],
              ["reset", "Reset", "Reset camera"],
            ].map(([action, label, title]) => (
              <button
                key={action}
                title={title}
                aria-label={title}
                className="hover:bg-white/15 rounded-full"
                style={{
                  minWidth: 30,
                  padding: "2px 6px",
                  fontSize: label.length > 1 ? 13 : 17,
                  cursor: "pointer",
                }}
                onClick={() => {
                  handleMouseLeave();
                  world.current?.change(action);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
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
