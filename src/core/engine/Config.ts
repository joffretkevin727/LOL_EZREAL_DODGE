export const STOP_EPSILON = 0.05;

export const SPELL_CONFIG = {
  Q: { cd: 4.5, castTime: 0.18, range: 11.5, speed: 22, radius: 0.45, damage: 95, cdrOnHit: 1.5, manaCost: 28 },
  W: { cd: 8.0, castTime: 0.18, range: 11.5, speed: 17, radius: 0.65, markDuration: 4.0, bonusDamage: 120, manaCost: 50, manaRefund: 60 },
  E: { cd: 13.0, castTime: 0.16, blinkRange: 4.8, boltRange: 7.5, boltSpeed: 24, boltRadius: 0.35, damage: 85, manaCost: 70 },
  R: { cd: 28.0, castTime: 0.9, range: 26.0, speed: 19, radius: 1.45, damage: 260, manaCost: 100 },
  FLASH: { cd: 30.0, blinkRange: 5.5, manaCost: 0 },
  AA: { speed: 20, radius: 0.25, damage: 65 },
} as const;

export const ENEMY_ATTACK = {
  MELEE_SLAM_RADIUS: 1.65,
  MELEE_DAMAGE: 125,
  MELEE_CD: 1.6,
  RANGED_SPEED: 14.5,
  RANGED_RANGE: 13.5,
  RANGED_RADIUS: 0.42,
  RANGED_DAMAGE: 115,
  RANGED_CD: 2.3,
} as const;