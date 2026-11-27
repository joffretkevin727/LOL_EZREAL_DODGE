import { Vec2 } from '../math/Vec2';

export type AnimState = 'IDLE' | 'MOVE' | 'ATTACK' | 'CAST_Q' | 'CAST_W' | 'CAST_E';
export type SpellKey = 'Q' | 'W' | 'E';
export type ProjectileKind = 'AA' | 'Q' | 'W' | 'E_BOLT';

export interface ArenaConfig {
  readonly radius: number;
}

export interface PendingCast {
  readonly spell: SpellKey;
  readonly target: Vec2;
  remainingTime: number;
}

export interface PlayerState {
  readonly position: Vec2;
  targetPosition: Vec2 | null;
  targetEnemyId: number | null;
  facingAngle: number;
  readonly radius: number;
  readonly moveSpeed: number;
  readonly turnSpeed: number;
  readonly attackRange: number;
  readonly baseAttackSpeed: number;
  attackCooldown: number;
  passiveStacks: number;
  passiveTimer: number;
  readonly passiveMaxStacks: number;
  readonly passiveDuration: number;
  readonly cooldowns: Record<SpellKey, number>;
  readonly maxCooldowns: Record<SpellKey, number>;
  pendingCast: PendingCast | null;
  animState: AnimState;
  animTimer: number;
}

export interface EnemyState {
  readonly id: number;
  readonly position: Vec2;
  readonly radius: number;
  hp: number;
  readonly maxHp: number;
  wMarkTimer: number;
  hitFlashTimer: number;
  outOfCombatTimer: number;
  readonly isDummy: boolean;
}

export interface ProjectileState {
  readonly id: number;
  readonly kind: ProjectileKind;
  readonly position: Vec2;
  readonly direction: Vec2;
  readonly speed: number;
  readonly radius: number;
  rangeRemaining: number;
  readonly damage: number;
  readonly targetEnemyId: number | null;
}

export type SimEvent =
  | { type: 'BLINK'; from: { x: number; z: number }; to: { x: number; z: number } }
  | { type: 'HIT'; x: number; z: number; damage: number; kind: ProjectileKind; isWDetonation: boolean }
  | { type: 'W_MARK'; x: number; z: number }
  | { type: 'W_DETONATE'; x: number; z: number; bonusDamage: number };

export interface GameState {
  tick: number;
  elapsedTime: number;
  readonly arena: ArenaConfig;
  readonly player: PlayerState;
  readonly enemies: EnemyState[];
  readonly projectiles: ProjectileState[];
}

export type GameCommand =
  | { type: 'RIGHT_CLICK'; target: { x: number; z: number } }
  | { type: 'STOP' }
  | { type: 'CAST'; spell: SpellKey; target: { x: number; z: number } };