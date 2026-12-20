// A full reserve earns less than a single tower every wave. Past 1,000
// coins the player can spend freely without sacrificing any interest.
export function waveInterest(gold: number) {
  return Math.min(20, Math.floor(gold / 50));
}

export function clearBonus(reward: number) {
  return Math.min(125, reward);
}

// Early scouts pay in full. Later packs bring more enemies, so scale
// rewards sublinearly and reserve the largest purses for named bosses.
export function bounty(reward: number, boss: boolean) {
  if (reward <= 14) return reward;
  return Math.min(boss ? 110 : 34, 14 + Math.round((reward - 14) * 0.3));
}
