// ============================================================
// Fantasy Tower Defense — Achievements
// Checked against live engine state; unlocks persist in localStorage.
// ============================================================

import type { GameEngineState } from './engine';
import { DIFFICULTY_MULTIPLIERS, WAVE_CONFIGS } from './constants';

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  icon: string;
  check: (s: GameEngineState) => boolean;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_blood', name: 'First Blood', icon: '🗡️',
    description: 'Slay your first enemy.',
    check: s => s.stats.enemiesKilled >= 1,
  },
  {
    id: 'wave_5', name: 'Holding the Line', icon: '🛡️',
    description: 'Survive 5 waves in a single battle.',
    check: s => s.stats.wavesSurvived >= 5,
  },
  {
    id: 'wave_10', name: 'Battle-Hardened', icon: '⚔️',
    description: 'Survive 10 waves in a single battle.',
    check: s => s.stats.wavesSurvived >= 10,
  },
  {
    id: 'boss_slayer', name: 'Boss Slayer', icon: '👑',
    description: 'Defeat your first boss.',
    check: s => s.stats.bossesKilled >= 1,
  },
  {
    id: 'boss_hunter', name: 'Trophy Hunter', icon: '🏆',
    description: 'Defeat 8 bosses in a single battle.',
    check: s => s.stats.bossesKilled >= 8,
  },
  {
    id: 'specialist', name: 'Specialist', icon: '★',
    description: 'Specialize a tower to level 4.',
    check: s => s.towers.some(t => Boolean(t.specialization)),
  },
  {
    id: 'grand_arsenal', name: 'Grand Arsenal', icon: '🏰',
    description: 'Have 12 towers standing at once.',
    check: s => s.towers.length >= 12,
  },
  {
    id: 'synergist', name: 'Synergist', icon: '🔗',
    description: 'Have 3 tower synergies active at once.',
    check: s => s.activeSynergies.length >= 3,
  },
  {
    id: 'dragon_hoard', name: "Dragon's Hoard", icon: '💰',
    description: 'Hold 1,500 gold at once.',
    check: s => s.stats.gold >= 1500,
  },
  {
    id: 'slayer_100', name: 'Centurion', icon: '💀',
    description: 'Slay 100 enemies in a single battle.',
    check: s => s.stats.enemiesKilled >= 100,
  },
  {
    id: 'slayer_500', name: 'Legion Breaker', icon: '☠️',
    description: 'Slay 500 enemies in a single battle.',
    check: s => s.stats.enemiesKilled >= 500,
  },
  {
    id: 'victor', name: 'Defender of the Realm', icon: '🏅',
    description: 'Complete the campaign on any map.',
    check: s => s.gameState === 'victory',
  },
  {
    id: 'untouchable', name: 'Untouchable', icon: '✨',
    description: 'Win without losing a single life.',
    check: s => s.gameState === 'victory' && s.stats.lives >= DIFFICULTY_MULTIPLIERS[s.difficulty].lives,
  },
  {
    id: 'nightmare', name: 'Nightmare Conqueror', icon: '🌙',
    description: 'Win on Nightmare difficulty.',
    check: s => s.gameState === 'victory' && s.difficulty === 'nightmare',
  },
  {
    id: 'endless_30', name: 'Eternal Vigil', icon: '♾️',
    description: `Reach wave 30 in endless mode.`,
    check: s => s.endlessMode && s.stats.wavesSurvived >= Math.max(30, WAVE_CONFIGS.length),
  },
];

const STORAGE_KEY = 'ftd_achievements';

export function getUnlockedAchievements(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

/** Check state against all achievement conditions; persist and return newly unlocked ones. */
export function checkAchievements(state: GameEngineState): AchievementDef[] {
  const unlocked = getUnlockedAchievements();
  const fresh: AchievementDef[] = [];
  for (const def of ACHIEVEMENTS) {
    if (unlocked[def.id]) continue;
    try {
      if (def.check(state)) {
        unlocked[def.id] = new Date().toISOString();
        fresh.push(def);
      }
    } catch { /* never let a bad check break the game */ }
  }
  if (fresh.length > 0) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(unlocked));
    } catch { /* storage full/blocked */ }
  }
  return fresh;
}
