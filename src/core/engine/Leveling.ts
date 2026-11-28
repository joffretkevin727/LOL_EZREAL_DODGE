export interface LevelStats {
  maxHp: number;
  maxMana: number;
  manaRegen: number;
  ad: number;
  baseAttackSpeed: number;
  abilityHaste: number;
  xpToNext: number;
}

export const MAX_LEVEL = 18;

export function getStatsForLevel(level: number): LevelStats {
  const lvl = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  const n = lvl - 1;

  return {
    maxHp: Math.round(600 + n * 102),
    maxMana: Math.round(375 + n * 70),
    manaRegen: Number((8.5 + n * 0.65).toFixed(1)),
    ad: Math.round(62 + n * 2.75),
    baseAttackSpeed: Number((0.665 * (1 + n * 0.025)).toFixed(3)),
    abilityHaste: Math.min(45, Math.floor(n * 2.5)),
    xpToNext: 180 + n * 100,
  };
}

export function getCooldownMultiplier(abilityHaste: number): number {
  return 100 / (100 + Math.max(0, abilityHaste));
}