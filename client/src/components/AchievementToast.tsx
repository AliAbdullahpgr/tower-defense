// ============================================================
// Fantasy Tower Defense — Achievement Unlock Toasts
// ============================================================

import { AnimatePresence, motion } from "framer-motion";
import { gameUiFonts, gameUiTheme } from "../lib/game-ui-theme";

export interface ToastItem {
  key: number;
  icon: string;
  name: string;
  description: string;
}

export default function AchievementToast({ toasts }: { toasts: ToastItem[] }) {
  return (
    <div
      style={{
        position: "fixed",
        top: 60,
        right: 252, // clear of the tower shop sidebar
        zIndex: 50,
        display: "flex",
        flexDirection: "column",
        gap: 8,
        pointerEvents: "none",
      }}
    >
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.key}
            initial={{ opacity: 0, x: 60, scale: 0.92 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 60, scale: 0.92 }}
            transition={{ type: "spring", stiffness: 300, damping: 24 }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "10px 14px",
              minWidth: 220,
              borderRadius: 6,
              background: "linear-gradient(135deg, rgba(40, 32, 8, 0.96), rgba(18, 22, 26, 0.96))",
              border: `2px solid ${gameUiTheme.gold}70`,
              boxShadow: `0 8px 24px rgba(0,0,0,0.5), 0 0 18px ${gameUiTheme.gold}25`,
            }}
          >
            <div style={{ fontSize: 22 }}>{toast.icon}</div>
            <div>
              <div style={{ color: gameUiTheme.gold, fontFamily: gameUiFonts.body, fontSize: 8, textTransform: "uppercase", letterSpacing: 1 }}>
                Achievement Unlocked
              </div>
              <div style={{ color: gameUiTheme.text, fontFamily: gameUiFonts.body, fontSize: 12, fontWeight: 700, marginTop: 1 }}>
                {toast.name}
              </div>
              <div style={{ color: gameUiTheme.muted, fontFamily: gameUiFonts.body, fontSize: 9, marginTop: 1 }}>
                {toast.description}
              </div>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
