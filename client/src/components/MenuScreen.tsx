import {charters,savedCharter} from "../game/campaign";
import {loadRank,prefersRanger} from "../game/rewards";
import { Castle, Swords, Map as MapIcon, Check, Shield } from "lucide-react";
import { createInitialState } from "../game/engine";
import { createWorld } from "../game/world3d";
import type { BossType } from "../game/bosses";
import { Legacy } from "./Rewards";
import BossGallery from "./BossGallery";
// ============================================================
// Fantasy Tower Defense — Menu Screen (Full Overhaul)
// Design: Painterly Storybook Fantasy
// Features: Tabbed layout, particles, shimmer title, settings,
//           improved map cards, leaderboard, how-to-play
// ============================================================

import { useEffect, useRef, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { MapId, Difficulty } from "../game/types";
import {
  MAP_CONFIGS,
  CELL_SIZE,
  GRID_COLS,
  GRID_ROWS,
  getPathCells,
} from "../game/constants";
import { SFX, Music } from "../game/audio";
import { ACHIEVEMENTS, getUnlockedAchievements } from "../game/achievements";

// ── Types ──────────────────────────────────────────────────

interface MenuScreenProps {
  onStart: (mapId: MapId, difficulty: Difficulty, trial?: BossType, lastStand?: boolean) => void;
}

interface HighScore {
  name: string;
  score: number;
  wave: number;
  map: string;
  difficulty: string;
  date: string;
}

type MenuTab = "bosses" | "play" | "leaderboard" | "settings" | "howtoplay";

// ── Helpers ────────────────────────────────────────────────

function getHighScores(): HighScore[] {
  try {
    return JSON.parse(localStorage.getItem("ftd_highscores") || "[]");
  } catch {
    return [];
  }
}

// ── Mini Map Preview ──────────────────────────────────────

function MapPreview({ mapId, size = 96 }: { mapId: MapId; size?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const mapConfig = MAP_CONFIGS[mapId];
    if (!mapConfig) return;

    ctx.fillStyle = "#0d1a08";
    ctx.fillRect(0, 0, size, size);

    const cellW = size / GRID_COLS;
    const cellH = size / GRID_ROWS;
    const pathCells = getPathCells(
      mapConfig.waypoints as Array<[number, number]>
    );

    for (let row = 0; row < GRID_ROWS; row++) {
      for (let col = 0; col < GRID_COLS; col++) {
        const key = `${col},${row}`;
        const x = col * cellW;
        const y = row * cellH;
        if (pathCells.has(key)) {
          ctx.fillStyle = "#8B7355";
        } else {
          ctx.fillStyle = (col + row) % 2 === 0 ? "#2A5A1A" : "#1A4A0A";
        }
        ctx.fillRect(x, y, cellW + 0.5, cellH + 0.5);
      }
    }

    // Power spots
    if (mapConfig.powerSpots) {
      ctx.fillStyle = "rgba(255,215,0,0.6)";
      for (const [c, r] of mapConfig.powerSpots) {
        ctx.beginPath();
        ctx.arc(
          c * cellW + cellW / 2,
          r * cellH + cellH / 2,
          2.5,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }

    // Waypoint line
    ctx.strokeStyle = "#FFD700";
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    const wp = mapConfig.waypoints as Array<[number, number]>;
    ctx.moveTo(wp[0][0] * cellW + cellW / 2, wp[0][1] * cellH + cellH / 2);
    for (let i = 1; i < wp.length; i++) {
      ctx.lineTo(wp[i][0] * cellW + cellW / 2, wp[i][1] * cellH + cellH / 2);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Entry / Exit
    ctx.fillStyle = "#4CAF50";
    ctx.beginPath();
    ctx.arc(
      wp[0][0] * cellW + cellW / 2,
      wp[0][1] * cellH + cellH / 2,
      3.5,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.fillStyle = "#EF5350";
    const last = wp[wp.length - 1];
    ctx.beginPath();
    ctx.arc(
      last[0] * cellW + cellW / 2,
      last[1] * cellH + cellH / 2,
      3.5,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }, [mapId, size]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      style={{
        borderRadius: "8px",
        border: "1px solid rgba(139,105,20,0.4)",
        flexShrink: 0,
      }}
    />
  );
}

// ── Data ───────────────────────────────────────────────────

const MAP_LABELS: Record<MapId, { name: string; desc: string; color: string }> =
  {
    serpentine: {
      name: "Serpentine Valley",
      desc: "A winding path through ancient ruins",
      color: "#22c55e",
    },
    crossroads: {
      name: "Crossroads",
      desc: "Enemies split across two paths",
      color: "#f59e0b",
    },
    spiral: {
      name: "Spiral Depths",
      desc: "A tight spiral — no room for error",
      color: "#ef4444",
    },
    maze: {
      name: "The Maze",
      desc: "A complex maze with many turns",
      color: "#a78bfa",
    },
    starfall:{name:"Starfall Keep",desc:"Twin switchbacks in the high pass",color:"#9378cc"},
    gauntlet: {
      name: "Gauntlet Run",
      desc: "A long straight gauntlet",
      color: "#f87171",
    },
  };

const DIFFICULTY_LABELS: Record<
  Difficulty,
  { name: string; desc: string; color: string; icon: string }
> = {
  easy: {
    name: "Apprentice",
    desc: "Extra gold and weaker enemies",
    color: "#22c55e",
    icon: "I",
  },
  normal: {
    name: "Knight",
    desc: "Balanced challenge",
    color: "#f59e0b",
    icon: "II",
  },
  hard: {
    name: "Warlord",
    desc: "Brutal — for veterans only",
    color: "#ef4444",
    icon: "III",
  },
  nightmare: {
    name: "Nightmare",
    desc: "Double enemy health and only 10 lives",
    color: "#dc2626",
    icon: "IV",
  },
};

const TAB_CONFIG: { id: MenuTab; label: string; icon: string }[] = [
  { id: "play", label: "Play", icon: ">" },
  { id: "bosses", label: "Bosses", icon: "♛" },
  { id: "leaderboard", label: "Hall of Fame", icon: "#" },
  { id: "settings", label: "Settings", icon: "*" },
  { id: "howtoplay", label: "How to Play", icon: "?" },
];

// ── Main Component ────────────────────────────────────────

export default function MenuScreen({ onStart }: MenuScreenProps) {
  const [selectedMap, setSelectedMap] = useState<MapId>("serpentine");
  const [selectedDifficulty, setSelectedDifficulty] =
    useState<Difficulty>("normal");
  const [activeTab, setActiveTab] = useState<MenuTab>("play");

  // Settings state
  const [sfxMuted, setSfxMuted] = useState(SFX.muted);
  const [musicVolume, setMusicVolume] = useState(Music.volume);

  const highScores = getHighScores();

  // ── Settings handlers ───────────────────────────────────

  const handleToggleSfx = useCallback(() => {
    SFX.toggle();
    setSfxMuted(SFX.muted);
    if (SFX.muted) {
      Music.stop();
    } else {
      Music.start();
    }
  }, []);

  const handleMusicVolume = useCallback((value: number) => {
    Music.volume = value;
    setMusicVolume(value);
  }, []);

  // ── Render ──────────────────────────────────────────────

  return (
    <div
      className="realm"
      style={{ position: "fixed", inset: 0, overflow: "hidden" }}
    >
      {/* Content */}
      <div
        style={{
          position: "relative",
          zIndex: 10,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          height: "100%",
          padding: "0 12px 12px",
          overflow: "hidden",
        }}
      >
        <div className="crest">
          <Castle />
          <h1>
            <span>Fantasy</span> Tower Defense
          </h1>
        </div>
        <nav className="realm-tabs">
          {TAB_CONFIG.map(({ id, label }, i) => {
            const icon = ["play", "crown", "trophy", "gear", "book"][i];
            return (
              <button
                key={id}
                aria-pressed={id === activeTab}
                onClick={() => setActiveTab(id)}
              >
                <img
                  src={"/art/" + icon + ".svg"}
                  width="29"
                  height="29"
                  alt=""
                />
                {label}
              </button>
            );
          })}
        </nav>

        {/* ── Tab Content ───────────────────────────── */}
        <div
          style={{
            flex: 1,
            width: "100%",
            maxWidth: "960px",
            minHeight: 0,
            overflow: "auto",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <AnimatePresence mode="wait">
            {activeTab === "play" && (
              <PlayTab
                key="play"
                selectedMap={selectedMap}
                setSelectedMap={setSelectedMap}
                selectedDifficulty={selectedDifficulty}
                setSelectedDifficulty={setSelectedDifficulty}
                onStart={stand => onStart(selectedMap, selectedDifficulty,undefined,stand)}
              />
            )}
            {activeTab === "bosses" && (
              <BossGallery
                key="bosses"
                onChallenge={type => onStart(selectedMap, "normal", type)}
              />
            )}
            {activeTab === "leaderboard" && (
              <LeaderboardTab key="leaderboard" highScores={highScores} />
            )}
            {activeTab === "settings" && (
              <SettingsTab
                key="settings"
                sfxMuted={sfxMuted}
                musicVolume={musicVolume}
                onToggleSfx={handleToggleSfx}
                onMusicVolume={handleMusicVolume}
              />
            )}
            {activeTab === "howtoplay" && <HowToPlayTab key="howtoplay" />}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function Battlefield({ mapId }: { mapId: MapId }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<ReturnType<typeof createWorld>>(null);
  const [fallback, setFallback] = useState(false);
  const terrain = useRef<ReturnType<typeof createInitialState> | null>(null);
  useEffect(() => {
    terrain.current = createInitialState(mapId);
  }, [mapId]);
  useEffect(() => {
    const view = (world.current = createWorld(canvas.current!));
    if (!view) {
      setFallback(true);
      return;
    }
    const layer = document.createElement("canvas");
    layer.width = GRID_COLS * CELL_SIZE;
    layer.height = GRID_ROWS * CELL_SIZE;
    const ctx = layer.getContext("2d")!;
    let prev = 0,
      id = 0;
    function tick(t: number) {
      if (terrain.current && t - prev > 32) {
        ctx.clearRect(0, 0, layer.width, layer.height);
        view!.render(terrain.current, Math.min(t - prev, 100), ctx);
        prev = t;
      }
      id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(id);
      view.dispose();
      world.current = null;
    };
  }, []);
  return (
    <div className="map-visual">
      {fallback ? (
        <MapPreview mapId={mapId} size={280} />
      ) : (
        <canvas
          aria-label={MAP_LABELS[mapId].name + " 3D preview"}
          ref={canvas}
        />
      )}
    </div>
  );
}

// ── Play Tab ──────────────────────────────────────────────

function PlayTab({
  selectedMap,
  setSelectedMap,
  selectedDifficulty,
  setSelectedDifficulty,
  onStart,
}: {
  selectedMap: MapId;
  setSelectedMap: (m: MapId) => void;
  selectedDifficulty: Difficulty;
  setSelectedDifficulty: (d: Difficulty) => void;
  onStart: (stand:boolean) => void;
}) {
  const [stand,setStand]=useState(false);
  const [rank]=useState(loadRank);
  const [ranger,setRanger]=useState(prefersRanger);
  return (
    <motion.div
      className="campaign"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <section className="atlas">
        <Battlefield mapId={selectedMap} />
        <div className="caption">
          <div>
            <h2>{MAP_LABELS[selectedMap].name}</h2>
            <p>
              {stand ? <>Calderon is at the gates. Spend <b>6,000 gold</b> to hold waves 19–23. Build at your own pace, then send the first wave.</> : <>{charters[selectedMap].story}{" "}
              <b>{savedCharter(selectedMap)?"♛ ":""}{charters[selectedMap].goal} · +60 gold</b></>}
            </p>
            {stand?<b>Unranked · No campaign progress</b>:<Legacy/>}

          </div>
          <span
            aria-label={
              "Map difficulty " + MAP_CONFIGS[selectedMap].difficulty + " of 5"
            }
          >
            {[1, 2, 3, 4, 5].map(i => (
              <i
                key={i}
                className={
                  i <= MAP_CONFIGS[selectedMap].difficulty ? "lit" : ""
                }
              />
            ))}
          </span>
        </div>
      </section>
      <section className="campaign-options">
{rank>0&&<button className="map-option" onClick={()=>{
              try{localStorage.setItem("kingdom.commander",ranger?"captain":"ranger");setRanger(!ranger)}catch{}
            }}>{ranger?"Ranger · targets air":"Captain · blocks ground"} ⇄</button>}
        <h3>
          <MapIcon size={16} /> Battlefield
        </h3>
        {(Object.keys(MAP_LABELS) as MapId[]).filter(id=>id!=="starfall"||rank>=3).map(id => (
          <button
            className="map-option"
            key={id}
            onClick={() => setSelectedMap(id)}
            aria-pressed={selectedMap === id}
          >
            {MAP_LABELS[id].name}
            {selectedMap === id && <Check size={16} />}
          </button>
        ))}
        <h3>
          <Shield size={16} /> Difficulty
        </h3>
        <div className="ranks">
          {(Object.keys(DIFFICULTY_LABELS) as Difficulty[]).map(id => (
            <button
              key={id}
              aria-pressed={id === selectedDifficulty}
              onClick={() => setSelectedDifficulty(id)}
            >
              {DIFFICULTY_LABELS[id].name}
            </button>
          ))}
        </div>
        <div className="campaign-mode" role="group" aria-label="Game mode">
          <button aria-pressed={!stand} onClick={()=>setStand(false)}>Campaign</button>
          <button aria-pressed={stand} onClick={()=>setStand(true)}>Last Stand</button>
        </div>
        <button className="start" onClick={()=>onStart(stand)}>
          <Swords size={19} />
          {stand?"Defend the Palace":"Begin the Battle"}
        </button>
      </section>
    </motion.div>
  );
}

// ── Leaderboard Tab ───────────────────────────────────────

function LeaderboardTab({ highScores }: { highScores: HighScore[] }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      transition={{ duration: 0.3 }}
      style={{ width: "100%", maxWidth: "600px" }}
    >
      <div
        style={{
          borderRadius: "14px",
          padding: "24px",
        }}
      >
        <div
          style={{
            fontFamily: "'Bitter', serif",
            color: "#164949",
            fontSize: "20px",
            textAlign: "center",
            marginBottom: "20px",
            textShadow: "0 0 15px rgba(239,186,103,0.3)",
          }}
        >
          Hall of Fame
        </div>

        {highScores.length === 0 ? (
          <div
            style={{
              color: "#164949",
              fontSize: "14px",
              textAlign: "center",
              padding: "40px 20px",
              fontFamily: "'Nunito', serif",
            }}
          >
            No heroes have been recorded yet.
            <br />
            <span style={{ color: "#2a6a6a", fontSize: "12px" }}>
              Be the first to defend the realm!
            </span>
          </div>
        ) : (
          <>
            {/* Header row */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "36px 1fr 100px 70px 80px",
                gap: "8px",
                padding: "6px 12px",
                marginBottom: "4px",
                fontSize: "10px",
                color: "#2a6a6a",
                fontFamily: "'Nunito', serif",
                textTransform: "uppercase",
                letterSpacing: "1px",
              }}
            >
              <span>Rank</span>
              <span>Champion</span>
              <span style={{ textAlign: "right" }}>Score</span>
              <span style={{ textAlign: "right" }}>Wave</span>
              <span style={{ textAlign: "right" }}>Date</span>
            </div>

            <div
              style={{ display: "flex", flexDirection: "column", gap: "4px" }}
            >
              {highScores.slice(0, 10).map((score, i) => {
                const rankColors = ["#FFD700", "#C0C0C0", "#CD7F32"];
                const isTop3 = i < 3;
                return (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.05 }}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "36px 1fr 100px 70px 80px",
                      gap: "8px",
                      alignItems: "center",
                      padding: "8px 12px",
                      borderRadius: "8px",
                      background: isTop3
                        ? `linear-gradient(135deg, ${rankColors[i]}10, transparent)`
                        : "rgba(90,103,132,0.1)",
                      border: isTop3
                        ? `1px solid ${rankColors[i]}30`
                        : "1px solid transparent",
                      fontSize: "12px",
                    }}
                  >
                    <span
                      style={{
                        color: isTop3 ? rankColors[i] : "#164949",
                        fontWeight: "bold",
                        fontFamily: "'Bitter', serif",
                        fontSize: isTop3 ? "14px" : "11px",
                      }}
                    >
                      {i + 1}
                    </span>
                    <span
                      style={{
                        color: "#164949",
                        fontFamily: "'Nunito', serif",
                        fontWeight: isTop3 ? "bold" : "normal",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {score.name}
                    </span>
                    <span
                      style={{
                        color: "#164949",
                        fontWeight: "bold",
                        textAlign: "right",
                        fontFamily: "'Bitter', serif",
                      }}
                    >
                      {score.score.toLocaleString()}
                    </span>
                    <span
                      style={{
                        color: "#164949",
                        textAlign: "right",
                        fontFamily: "'Bitter', serif",
                      }}
                    >
                      {score.wave}
                    </span>
                    <span
                      style={{
                        color: "#2a6a6a",
                        textAlign: "right",
                        fontSize: "10px",
                      }}
                    >
                      {score.date}
                    </span>
                  </motion.div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Achievements gallery */}
      <div
        style={{
          borderRadius: "14px",
          padding: "24px",

          marginTop: "16px",
        }}
      >
        <div
          style={{
            fontFamily: "'Bitter', serif",
            color: "#fbbf24",
            fontSize: "18px",
            textAlign: "center",
            marginBottom: "16px",
            textShadow: "0 0 15px rgba(251,191,36,0.3)",
          }}
        >
          Achievements
        </div>
        <AchievementsGrid />
      </div>
    </motion.div>
  );
}

function AchievementsGrid() {
  const unlocked = getUnlockedAchievements();
  const unlockedCount = ACHIEVEMENTS.filter(a => unlocked[a.id]).length;
  return (
    <>
      <div
        style={{
          color: "#164949",
          fontSize: "11px",
          textAlign: "center",
          marginBottom: "12px",
          fontFamily: "'Nunito', serif",
        }}
      >
        {unlockedCount} / {ACHIEVEMENTS.length} unlocked
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
          gap: "8px",
        }}
      >
        {ACHIEVEMENTS.map(def => {
          const isUnlocked = Boolean(unlocked[def.id]);
          return (
            <div
              key={def.id}
              title={def.description}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "8px 10px",
                borderRadius: "8px",
                background: isUnlocked
                  ? "linear-gradient(135deg, rgba(251,191,36,0.12), rgba(90,103,132,0.08))"
                  : "rgba(90,103,132,0.08)",
                border: isUnlocked
                  ? "1px solid rgba(251,191,36,0.35)"
                  : "1px solid rgba(90,103,132,0.25)",
                opacity: isUnlocked ? 1 : 0.45,
                filter: isUnlocked ? "none" : "grayscale(0.8)",
              }}
            >
              <span style={{ fontSize: "18px" }}>{def.icon}</span>
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    color: isUnlocked ? "#fbbf24" : "#164949",
                    fontSize: "11px",
                    fontWeight: "bold",
                    fontFamily: "'Nunito', serif",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {def.name}
                </div>
                <div
                  style={{
                    color: "#164949",
                    fontSize: "9px",
                    lineHeight: 1.3,
                  }}
                >
                  {def.description}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

// ── Settings Tab ──────────────────────────────────────────

function SettingsTab({
  sfxMuted,
  musicVolume,
  onToggleSfx,
  onMusicVolume,
}: {
  sfxMuted: boolean;
  musicVolume: number;
  onToggleSfx: () => void;
  onMusicVolume: (v: number) => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      transition={{ duration: 0.3 }}
      style={{ width: "100%", maxWidth: "420px" }}
    >
      <div
        style={{
          borderRadius: "14px",
          padding: "28px 32px",
        }}
      >
        <div
          style={{
            fontFamily: "'Bitter', serif",
            color: "#164949",
            fontSize: "20px",
            textAlign: "center",
            marginBottom: "24px",
            textShadow: "0 0 15px rgba(239,186,103,0.3)",
          }}
        >
          Settings
        </div>

        {/* Audio Section */}
        <div
          style={{
            marginBottom: "24px",
          }}
        >
          <div
            style={{
              fontFamily: "'Nunito', serif",
              color: "#164949",
              fontSize: "12px",
              textTransform: "uppercase",
              letterSpacing: "2px",
              marginBottom: "16px",
              paddingBottom: "6px",
              borderBottom: "1px solid rgba(90,103,132,0.3)",
            }}
          >
            Audio
          </div>

          {/* SFX Toggle */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "16px",
            }}
          >
            <span
              style={{
                color: "#164949",
                fontSize: "14px",
                fontFamily: "'Nunito', serif",
              }}
            >
              Sound Effects
            </span>
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={onToggleSfx}
              style={{
                padding: "6px 18px",
                borderRadius: "8px",
                border: sfxMuted ? "1px solid #991b1b" : "1px solid #22c55e",
                background: sfxMuted
                  ? "rgba(127,29,29,0.3)"
                  : "rgba(22,101,52,0.3)",
                color: sfxMuted ? "#fca5a5" : "#86efac",
                fontSize: "12px",
                fontWeight: "bold",
                cursor: "pointer",
                fontFamily: "'Nunito', serif",
                transition: "all 0.2s",
              }}
            >
              {sfxMuted ? "MUTED" : "ON"}
            </motion.button>
          </div>

          {/* Music Volume */}
          <div style={{ marginBottom: "8px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "10px",
              }}
            >
              <span
                style={{
                  color: "#164949",
                  fontSize: "14px",
                  fontFamily: "'Nunito', serif",
                }}
              >
                Music Volume
              </span>
              <span
                style={{
                  color: "#164949",
                  fontSize: "13px",
                  fontFamily: "'Bitter', serif",
                  fontWeight: "bold",
                  minWidth: "36px",
                  textAlign: "right",
                }}
              >
                {Math.round(musicVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(musicVolume * 100)}
              onChange={e => onMusicVolume(Number(e.target.value) / 100)}
              style={{
                width: "100%",
                accentColor: "#164949",
                cursor: "pointer",
                height: "6px",
              }}
            />
          </div>
        </div>

        {/* Gameplay Section */}
        <div>
          <div
            style={{
              fontFamily: "'Nunito', serif",
              color: "#164949",
              fontSize: "12px",
              textTransform: "uppercase",
              letterSpacing: "2px",
              marginBottom: "16px",
              paddingBottom: "6px",
              borderBottom: "1px solid rgba(90,103,132,0.3)",
            }}
          >
            Controls
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "8px",
              fontSize: "12px",
              fontFamily: "'Nunito', serif",
            }}
          >
            {[
              ["ESC", "Deselect tower"],
              ["Space / P", "Pause / Resume"],
              ["1 - 0", "Select tower (row 1)"],
              ["Q - Y", "Select tower (row 2)"],
              ["Click", "Place / select tower"],
            ].map(([key, desc]) => (
              <div
                key={key}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span
                  style={{
                    color: "#164949",
                    background: "rgba(239,186,103,0.1)",
                    padding: "2px 8px",
                    borderRadius: "4px",
                    fontSize: "11px",
                    fontFamily: "'Bitter', serif",
                    border: "1px solid rgba(239,186,103,0.2)",
                  }}
                >
                  {key}
                </span>
                <span style={{ color: "#164949" }}>{desc}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

// ── How to Play Tab ───────────────────────────────────────

function HowToPlayTab() {
  const sections = [
    {
      title: "Getting Started",
      items: [
        "Choose a tower in the bottom dock or use a shortcut (1–0, Q–Y)",
        "Tap open ground to build, or drag a tower from the dock. Escape cancels placement.",
        "Double-tap the red flag, middle bend or gate for a zone view. From wave four, hold the road for a frost ward. It slows ground enemies for six seconds after contact, or eight in rain or snow.",
        "Z looks toward the entrance, X looks down on the middle and C faces the palace. V follows a marked enemy, boss or commander.",
        "Tap your commander, then tap a destination. Tap an enemy to concentrate tower fire. Double-tap it to follow. Drag to break away.",
        "Drag sideways to orbit, or up and down to tilt. Drag half a screen or press F to see the opposite side.",
        "Pan with two fingers, Shift-drag or right-drag. Pinch, scroll or use + and − to zoom. Double-tap a location for a close view, then double-tap terrain again to pull back. Home resets the camera.",
        "Press H or tap your commander, then choose a destination. G casts Shield or Volley once per wave. Team kills strengthen your commander. Select a barracks and Rally to move its troops.",
        "Hold a tower during battle to double fire or muster speed for eight seconds, once per wave. A boosted tower ignores Firestorm.",
        "Freeze or Storm interrupts a cast for 55% extra damage. Match the recommended spell for eight seconds of vulnerability.",
        "Choose a reward after each wave. Rushing stacks waves and saves their rewards until the road is clear.",
        "Press Send Wave or wait for auto-start",
      ],
    },
    {
      title: "Tower Strategy",
      items: [
        "Upgrade towers for increased damage and range",
        "Mix tower types for synergy bonuses (Frost + Ballista, etc.)",
        "Place towers on Power Spots for stat bonuses",
        "Infantry, Hero, and Beast towers spawn allies that block enemies",
      ],
    },
    {
      title: "Economy",
      items: [
        "Earn gold by defeating enemies each wave",
        "Unspent gold earns interest between waves",
        "Sell towers for partial refund when repositioning",
        "Use Gold Rush ability for an emergency gold boost",
      ],
    },
    {
      title: "Advanced Tips",
      items: [
        "Use active abilities: Lightning Storm, Freeze Wave, Gold Rush",
        "Toggle Endless Mode after wave 12 for infinite challenge",
        "Speed controls: 1x, 2x, 4x during waves",
        "Rush the next wave early for bonus gold",
      ],
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      transition={{ duration: 0.3 }}
      style={{ width: "100%", maxWidth: "640px" }}
    >
      <div
        style={{
          borderRadius: "14px",
          padding: "24px",
        }}
      >
        <div
          style={{
            fontFamily: "'Bitter', serif",
            color: "#164949",
            fontSize: "20px",
            textAlign: "center",
            marginBottom: "24px",
            textShadow: "0 0 15px rgba(239,186,103,0.3)",
          }}
        >
          How to Play
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
            gap: "16px",
          }}
        >
          {sections.map((section, si) => (
            <motion.div
              key={section.title}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: si * 0.1 }}
              style={{
                background: "transparent",
                border: "1px solid rgba(90,103,132,0.3)",
                borderRadius: "10px",
                padding: "16px",
              }}
            >
              <div
                style={{
                  fontFamily: "'Nunito', serif",
                  fontWeight: "bold",
                  color: "#164949",
                  fontSize: "13px",
                  marginBottom: "10px",
                  paddingBottom: "6px",
                  borderBottom: "1px solid rgba(90,103,132,0.25)",
                }}
              >
                {section.title}
              </div>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                {section.items.map((item, i) => (
                  <div
                    key={i}
                    style={{
                      display: "flex",
                      gap: "8px",
                      fontSize: "11px",
                      color: "#164949",
                      lineHeight: 1.5,
                      fontFamily: "'Nunito', serif",
                    }}
                  >
                    <span
                      style={{
                        color: "#164949",
                        flexShrink: 0,
                        marginTop: "1px",
                      }}
                    >
                      -
                    </span>
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}
