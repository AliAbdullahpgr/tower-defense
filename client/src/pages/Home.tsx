"use client";

// ============================================================
// Fantasy Tower Defense — Main Game Page
// Design: Painterly Storybook Fantasy
// ============================================================

import { useState, useEffect, useRef, useCallback } from "react";
import { GameEngine } from "../game/engine";
import type { GameEngineState } from "../game/engine";
import GameCanvas, { type Placement } from "../components/GameCanvas";
import GameHUD from "../components/GameHUD";
import TowerShop from "../components/TowerShop";
import MenuScreen from "../components/MenuScreen";
import GameOverlay from "../components/GameOverlay";
import SettingsPanel from "../components/SettingsPanel";
import AchievementToast, {
  type ToastItem,
} from "../components/AchievementToast";
import { checkAchievements } from "../game/achievements";
import Rewards from "../components/Rewards";
import FieldOrders from "../components/FieldOrders";
import { Music, SFX } from "../game/audio";

// Singleton engine to avoid re-creation issues
let globalEngine: GameEngine | null = null;

export default function Home() {
  const [gameState, setGameState] = useState<GameEngineState | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const placement = useRef<Placement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const initializedRef = useRef(false);
  const toastKeyRef = useRef(0);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    const onState = (state: GameEngineState) => {
      setGameState({ ...state });
      if (
        !state.trial && !state.lastStand &&
        (state.gameState === "playing" || state.gameState === "victory")
      ) {
        const fresh = checkAchievements(state);
        if (fresh.length > 0) {
          const items = fresh.map(def => ({
            key: ++toastKeyRef.current,
            icon: def.icon,
            name: def.name,
            description: def.description,
          }));
          setToasts(prev => [...prev, ...items]);
          for (const item of items) {
            const key = item.key;
            setTimeout(() => {
              setToasts(prev => prev.filter(t => t.key !== key));
            }, 4500);
          }
        }
      }
    };

    if (!globalEngine) {
      globalEngine = new GameEngine(onState);
    } else {
      globalEngine.setStateChangeCallback(onState);
    }

    engineRef.current = globalEngine;
    // Debug/testing hook
    (window as unknown as Record<string, unknown>).__ftdEngine = globalEngine;
    setGameState({ ...globalEngine.getState() });

    return () => {
      // Don't stop the engine on cleanup — just detach
    };
  }, []);

  const handleStart = useCallback(
    (
      mapId?: import("../game/types").MapId,
      difficulty?: import("../game/types").Difficulty,
      trial?: import("../game/bosses").BossType, lastStand=false
    ) => {
      engineRef.current?.startGame(mapId, difficulty, trial,true,lastStand);
      if (!SFX.muted) Music.start();
    },
    []
  );

  const handleRestart = useCallback(() => {
    // Restart on the same map and difficulty, not the defaults
    const current = engineRef.current?.getState();
    engineRef.current?.startGame(
      current?.mapId,
      current?.difficulty,
      current?.trial,false,current?.lastStand
    );
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.pauseGame();
  }, []);

  const handleNextWave = useCallback(() => {
    if (engineRef.current) {
      const s = engineRef.current.getState();
      if (!s.waveInProgress) engineRef.current.startNextWave();
    }
  }, []);

  const handleSendNextWave = useCallback(() => {
    engineRef.current?.sendNextWaveDuringWave();
  }, []);

  const handleReturnToMenu = useCallback(() => {
    Music.stop();
    engineRef.current?.stopGame();
  }, []);

  const handleOpenSettings = useCallback(() => {
    setShowSettings(true);
  }, []);

  const handleCloseSettings = useCallback(() => {
    setShowSettings(false);
  }, []);

  useEffect(() => {
    try {
      if (!localStorage.getItem("ftd.help.seen")) {
        setHelpOpen(true);
        localStorage.setItem("ftd.help.seen", "1");
      }
    } catch {
      /* private mode */
    }
  }, []);

  const handleToggleHelp = useCallback(() => {
    setHelpOpen(open => {
      const next = !open;
      try {
        localStorage.setItem("ftd.help.seen", "1");
      } catch {
        /* private mode */
      }
      return next;
    });
  }, []);

  // All tower types in order for hotkey selection
  const TOWER_HOTKEYS: Array<[string, import("../game/types").TowerType]> = [
    ["1", "archer"],
    ["2", "mage"],
    ["3", "cannon"],
    ["4", "frost"],
    ["5", "lightning"],
    ["6", "poison"],
    ["7", "ballista"],
    ["8", "infantry"],
    ["9", "archer_barracks"],
    ["0", "pikeman_barracks"],
    ["q", "hero"],
    ["w", "paladin_shrine"],
    ["e", "beastmaster"],
    ["r", "necromancer"],
    ["t", "catapult"],
    ["y", "tesla"],
  ];

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Don't handle hotkeys when typing in inputs
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      )
        return;

      const current=engineRef.current?.getState();
      if(engineRef.current?.preparing||current?.rewards.length)return;
      if (current?.gameState === "playing" && !current.trial && !showSettings &&
          !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) {
        if (e.key.toLowerCase() === "g") {
          engineRef.current?.heroSkill();
          return;
        }
        if (e.key.toLowerCase() === "h") {
          engineRef.current?.command("royal-guard");
          return;
        }
      }
      if (e.key === "Escape") {
        if (showSettings) {
          setShowSettings(false);
        } else {
          engineRef.current?.selectTowerType(null);
          engineRef.current?.selectTower(null);
        }
      }
      if (e.key === " " && e.target instanceof HTMLButtonElement) return;
      if (e.key === " " || e.key === "p" || e.key === "P") {
        e.preventDefault();
        engineRef.current?.pauseGame();
      }

      const towerType = TOWER_HOTKEYS.find(
        ([key]) => key === e.key.toLowerCase()
      )?.[1];
      if (towerType) {
        const currentState = engineRef.current?.getState();
        if (currentState?.gameState === "playing") {
          if (currentState.selectedTowerType === towerType) {
            engineRef.current?.selectTowerType(null);
          } else {
            engineRef.current?.selectTowerType(towerType);
          }
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [showSettings]);

  if (!gameState || !engineRef.current) {
    return (
      <div
        style={{
          height: "100dvh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#daf1f1",
        }}
      >
        <div
          style={{
            color: "#086f60",
            fontSize: "1.25rem",
            fontFamily: "Bitter, serif",
          }}
        >
          Loading the realm...
        </div>
      </div>
    );
  }

  const gs = gameState.gameState;
  const isMenu = gs === "menu";

  if (isMenu) {
    return <MenuScreen onStart={handleStart} />;
  }

  // Full-screen game layout — fits exactly in viewport
  return (
    <div
      className="battle"
      style={{
        width: "100%",
        height: "100dvh",
        overflow: "hidden",
        background: "#bce3eb",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* HUD bar — fixed height */}
      {engineRef.current.preparing && <div className="rallying" role="status"><img src="/art/shield.svg" alt="" width={66}/><strong>Rallying the guard…</strong>Preparing the battlefield</div>}
      <GameHUD
        state={gameState}
        engine={engineRef.current!}
        onPause={handlePause}
        onNextWave={handleNextWave}
        onSendNextWave={handleSendNextWave}
        onReturnToMenu={handleReturnToMenu}
        helpOpen={helpOpen}
        onToggleHelp={handleToggleHelp}
      />

      {/* Main game area — takes remaining height */}
      <div
        className="battle-stage"
        style={{ flex: 1, display: "flex", minHeight: 0 }}
      >
        {/* Canvas area */}
        <div
          style={{
            position: "relative",
            flex: 1,
            minWidth: 0,
          }}
        >
          <GameCanvas
            placement={placement}
            engine={engineRef.current}
            state={gameState}
          />
          {gs==="playing" && !gameState.rewards.length && <FieldOrders state={gameState} engine={engineRef.current}/>}
          {/* Overlay for victory/defeat/pause */}
          {gs !== "playing" && (
            <div style={{ position: "absolute", inset: 0, zIndex: 10 }}>
              <GameOverlay
                state={gameState}
                onStart={handleStart}
                onRestart={handleRestart}
                onReturnToMenu={handleReturnToMenu}
                onResume={handlePause}
                onOpenSettings={handleOpenSettings}
              />
            </div>
          )}
        </div>
      </div>
      <TowerShop
        placement={placement}
        state={gameState}
        engine={engineRef.current}
      />
      {gameState.rewards.length>0&&<Rewards state={gameState} choose={id=>engineRef.current?.chooseReward(id)}/>}
      {/* Achievement unlock toasts */}
      <AchievementToast toasts={toasts} />

      {/* Settings Panel Overlay */}
      {showSettings && <SettingsPanel onClose={handleCloseSettings} />}
    </div>
  );
}
