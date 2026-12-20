import analysis from "./BattleReport.module.css";
import {bosses} from "../game/bosses";
import { MAP_CONFIGS,TOWER_DEFINITIONS } from "../game/constants";
import styles from "./Rewards.module.css";
// ============================================================
// Fantasy Tower Defense — Game Overlay Screens
// Ultra clean, less boxy design
// ============================================================

import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { GameEngineState } from "../game/engine";
import { campaignEnding } from "../game/campaign";
import {
  buttonStyle,
  gameUiFonts,
  gameUiTheme,
  metricValueStyle,
  panelStyle,
  sectionTitleStyle,
} from "../lib/game-ui-theme";

interface GameOverlayProps {
  state: GameEngineState;
  onStart: () => void;
  onRestart: () => void;
  onReturnToMenu: () => void;
  onResume: () => void;
  onOpenSettings?: () => void;
}

interface HighScore {
  name: string;
  score: number;
  wave: number;
  map: string;
  difficulty: string;
  date: string;
}

function saveHighScore(score: HighScore) {
  try {
    const scores: HighScore[] = JSON.parse(localStorage.getItem("ftd_highscores") || "[]");
    scores.push(score);
    scores.sort((a, b) => b.score - a.score);
    localStorage.setItem("ftd_highscores", JSON.stringify(scores.slice(0, 20)));
  } catch {}
}

export default function GameOverlay({
  state,
  onRestart,
  onReturnToMenu,
  onResume,
  onOpenSettings,
}: GameOverlayProps) {
  return (
    <AnimatePresence>
      {state.gameState === "victory" ? (
        <ResultScreen key="victory" state={state} mode="victory" onRestart={onRestart} onReturnToMenu={onReturnToMenu} />
      ) : null}
      {state.gameState === "defeat" ? (
        <ResultScreen key="defeat" state={state} mode="defeat" onRestart={onRestart} onReturnToMenu={onReturnToMenu} />
      ) : null}
      {state.gameState === "paused" ? (
        <PauseScreen state={state} key="paused" onResume={onResume} onReturnToMenu={onReturnToMenu} onOpenSettings={onOpenSettings} />
      ) : null}
    </AnimatePresence>
  );
}

function OverlayShell({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      style={{
        position: "fixed",
        zIndex: 30,
        overflowY: "auto",
        inset: 0,
        display: "flex",
        alignItems: "safe center",
        justifyContent: "center",
        padding: 14,
        background: gameUiTheme.veil,
        backdropFilter: "blur(4px)",
        WebkitBackdropFilter: "blur(4px)",
      }}
    >
      {children}
    </motion.div>
  );
}

function ResultScreen({
  state,
  mode,
  onRestart,
  onReturnToMenu,
}: {
  state: GameEngineState;
  mode: "victory" | "defeat";
  onRestart: () => void;
  onReturnToMenu: () => void;
}) {
  const { stats, mapId, difficulty } = state;
  const [name, setName] = useState("");
  const [saved, setSaved] = useState(false);
  const win = mode === "victory";

  const handleSave = () => {
    if (!name.trim()) return;
    saveHighScore({
      name: name.trim(),
      score: stats.score,
      wave: stats.wave,
      map: mapId,
      difficulty,
      date: new Date().toLocaleDateString(),
    });
    setSaved(true);
  };

  const statItems = win
    ? [
        ["Final Score", stats.score.toLocaleString(), gameUiTheme.accent],
        ["Gold Left", `${stats.gold}`, gameUiTheme.gold],
        ["Enemies Slain", stats.enemiesKilled.toString(), gameUiTheme.success],
        ["Towers Built", stats.towersPlaced.toString(), gameUiTheme.info],
        ["Damage Dealt", Math.round(stats.damageDealt).toLocaleString(), gameUiTheme.danger],
        ["Waves Cleared", (stats.wavesSurvived-(state.lastStand?18:0)).toString(), gameUiTheme.violet],
      ]
    : [
        ["Wave Reached", `${stats.wave} / ${stats.totalWaves}`, gameUiTheme.warning],
        ["Score", stats.score.toLocaleString(), gameUiTheme.accent],
        ["Enemies Slain", stats.enemiesKilled.toString(), gameUiTheme.success],
        ["Towers Built", stats.towersPlaced.toString(), gameUiTheme.info],
        ["Damage Dealt", Math.round(stats.damageDealt).toLocaleString(), gameUiTheme.danger],
        ["Gold Earned", `${stats.goldEarned}`, gameUiTheme.gold],
      ];

  return (
    <OverlayShell>
      <motion.div
        initial={{ y: 20, opacity: 0, scale: 0.96 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 20 }}
        style={{
          ...panelStyle({ padding: "28px", glow: true }),
          width: "min(420px, 100%)",
        }}
      >
        <div style={{ textAlign: "center", marginBottom: 18 }}>
          <div style={{
            ...sectionTitleStyle(),
            fontSize: 28,
            color: win ? gameUiTheme.success : gameUiTheme.danger,
            textShadow: win 
              ? `0 0 15px ${gameUiTheme.success}30`
              : `0 0 15px ${gameUiTheme.danger}30`,
          }}>
            {win ? "Victory" : "Defeat"}
          </div>
          <div style={{
            color: gameUiTheme.muted,
            fontFamily: gameUiFonts.body,
            fontSize: win && !state.trial ? 14 : 11,
            marginTop: 6,
            lineHeight: 1.4,
          }}>
            {win
              ? state.trial ? "Boss defeated" : state.lastStand?"Five assaults repelled. The palace stands.":campaignEnding(state)
              : state.breach ? state.breach.name+" broke through the palace gates." : "Calderon’s host breached the palace gates."}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 6 }}>
          {statItems.map(([label, value, color]) => (
            <StatCard key={label} label={label} value={String(value)} color={String(color)} />
          ))}
        </div>

        <BattleReport state={state} />
        <div style={{ marginTop: 14 }}>
          {state.trial||state.lastStand ? <div style={{textAlign:"center",color:"#dfbc85"}}>{state.lastStand?"Last Stand":"Boss challenge"} · Unranked</div> : !saved ? (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <input
                type="text"
                placeholder="Your name..."
                value={name}
                maxLength={20}
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => { if (event.key === "Enter") handleSave(); }}
                style={{
                  flex: 1,
                  minWidth: 140,
                  padding: "8px 12px",
                  borderRadius: 14,
                  border: `1px solid ${gameUiTheme.border}`,
                  background: "rgba(32, 46, 73, 0.4)",
                  color: gameUiTheme.text,
                  outline: "none",
                  fontFamily: gameUiFonts.body,
                  fontSize: 11,
                }}
              />
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleSave}
                disabled={!name.trim()}
                style={{
                  ...buttonStyle("accent"),
                  opacity: name.trim() ? 1 : 0.4,
                }}
              >
                Save
              </motion.button>
            </div>
          ) : (
            <div style={{
              padding: "10px",
              borderRadius: 14,
              background: `${gameUiTheme.success}10`,
              color: gameUiTheme.success,
              fontFamily: gameUiFonts.body,
              fontSize: 11,
              textAlign: "center",
            }}>
              Score saved
            </div>
          )}
        </div>

        <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 16 }}>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onRestart}
            style={buttonStyle(win ? "success" : "accent")}
          >
            {win ? "Play Again" : "Try Again"}
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onReturnToMenu}
            style={buttonStyle("ghost")}
          >
            Menu
          </motion.button>
        </div>
      </motion.div>
    </OverlayShell>
  );
}

function PauseScreen({state,onResume,onReturnToMenu,onOpenSettings}:Pick<GameOverlayProps,"state"|"onResume"|"onReturnToMenu"|"onOpenSettings">) {
 const [leaving,setLeaving]=useState(false);
 const {stats}=state;
 return <OverlayShell>
   <section className={styles.pause} role="dialog" aria-modal="true" aria-labelledby="pause-title" style={panelStyle({padding:"28px",glow:true})}>
    <img src="/art/crown.svg" width="64" height="64" alt="" style={{margin:"auto"}}/>
    <div className={styles.wave}>{MAP_CONFIGS[state.mapId].name}</div>
    <h2 id="pause-title">{leaving?"Leave the battle?":"Battle paused"}</h2>
    <p className={styles.intel}>{leaving?"This run will end. Your commander rank will stay.":(state.trial?"Boss trial":"Wave "+(stats.wave + Number(!state.waveInProgress) || 1))+" · "+stats.lives+" lives · "+stats.gold+" gold"}</p>
    {!leaving && <BattleReport state={state}/> }
    <button autoFocus style={buttonStyle("accent")} onClick={onResume}>Resume battle</button>
    {!leaving&&onOpenSettings&&<button style={buttonStyle("soft")} onClick={onOpenSettings}>Settings</button>}
    {leaving&&<button style={buttonStyle("soft")} onClick={()=>setLeaving(false)}>Go back</button>}
    <button style={buttonStyle("ghost")} onClick={()=>leaving?onReturnToMenu():setLeaving(true)}>{leaving?"End run and leave":"Return to menu"}</button>
   </section>
 </OverlayShell>
}

function StatCard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{
      padding: "8px 10px",
      background: "rgba(32, 46, 73, 0.3)",
      borderRadius: 16,
      textAlign: "left",
      border: `1px solid ${gameUiTheme.border}`,
    }}>
      <div style={{ color: gameUiTheme.mutedSoft, fontFamily: gameUiFonts.body, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.4 }}>
        {label}
      </div>
      <div style={{ ...metricValueStyle(color), fontSize: 14, marginTop: 2 }}>{value}</div>
    </div>
  );
}
function BattleReport({state}:{state:GameEngineState}){
 const {stats}=state;
 const ranked=(table:Record<string,number>)=>Object.entries(table).filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]);
 const losses=ranked(state.losses);
 const kills=ranked(stats.towerKills).map(([id,n])=>[TOWER_DEFINITIONS[id]?.name??id,n] as const);
 const other=stats.enemiesKilled-kills.reduce((sum,[,n])=>sum+n,0);
 if(other>0)kills.push(["Other kills",other]);
 const active=state.enemies.find(e=>e.isBoss&&e.alive&&!e.dying);
 const threat=losses[0]?.[0]??"";
 const boss=bosses.find(b=>active?b.type===active.type:b.name===threat);
 const advice=state.gameState==="victory" && state.trial?"Duel won. Try a different tower combination to finish with more gold.":boss?boss.name+" · "+boss.counter:
 threat==="Hydra head"?"Build Frost at the last bend. Save Storm until Viridia splits.":
 /Wyvern|Juggernaut|Armor/i.test(threat)?"Place a Mage where the road doubles back. Its splash hits flyers and armored troops.":
 threat?"Pair Frost with a Cannon at a bend so the blast catches a crowd.":
 state.towers.length===0?"Place a tower between two stretches of road to hit enemies twice.":
 stats.gold>=350&&!state.trial?"Visit the West Bell to fund the village or invest in tower upgrades.":
 stats.gold>=100&&!state.towers.some(t=>t.type==="mage")?"Keep 100 gold in reserve for a Mage when armored troops or flyers appear.":
 "Tap a dangerous enemy to focus fire before it leaves tower range.";
 return <section className={analysis.report} aria-label="Battle report">
   {losses.length>0&&<strong>Most lives lost · {threat} (−{losses[0][1]})</strong>}
   <p>{advice}</p>
   <details>
     <summary>{stats.enemiesKilled} slain · {stats.bossesKilled} boss{stats.bossesKilled===1?"":"es"} · Breakdown</summary>
     <div className={analysis.rows}>
       {kills.length===0&&<span>No kills recorded yet</span>}
       {kills.map(([name,n])=><div key={name}><span>{name}</span><i style={{width:Math.round(100*n/stats.enemiesKilled)+"%"}}/><b>{n}</b></div>)}
       {losses.length>0&&<strong>Lives lost by enemy</strong>}
       {losses.map(([name,n])=><div key={name}><span>{name}</span><b>−{n}</b></div>)}
     </div>
   </details>
 </section>
}
