import { Vec2 } from '../math/Vec2';

export type AnimState = 'IDLE' | 'MOVE' | 'ATTACK' | 'CAST_Q' | 'CAST_W' | 'CAST_E' | 'CAST_R';
export type SpellKey = 'Q' | 'W' | 'E' | 'R' | 'FLASH';
export type ProjectileKind = 'AA' | 'Q' | 'W' | 'E_BOLT' | 'R' | 'ENEMY_BOLT';
export type ProjectileOwner = 'PLAYER' | 'ENEMY';
export type EnemyKind = 'MELEE' | 'RANGED';
export type EnemyAiState = 'CHASE' | 'WINDUP';
export type GamePhase = 'MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';
export type GameMode = 'SURVIVAL' | 'PURE_DODGE' | 'SANDBOX';
export type Difficulty = 'EASY' | 'NORMAL' | 'HARD' | 'CHALLENGER';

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
  attackMoveTarget: Vec2 | null;
  targetEnemyId: number | null;
  facingAngle: number;
  readonly radius: number;
  readonly moveSpeed: number;
  readonly turnSpeed: number;
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  xpToNext: number;
  mana: number;
  maxMana: number;
  manaRegen: number;
  ad: number;
  abilityHaste: number;
  hitFlashTimer: number;
  readonly attackRange: number;
  baseAttackSpeed: number;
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
  readonly kind: EnemyKind;
  readonly position: Vec2;
  facingAngle: number;
  readonly radius: number;
  hp: number;
  readonly maxHp: number;
  readonly moveSpeed: number;
  readonly attackRange: number;
  attackCooldown: number;
  aiState: EnemyAiState;
  windupTimer: number;
  readonly windupDuration: number;
  readonly aimPoint: Vec2;
  wMarkTimer: number;
  hitFlashTimer: number;
}

export interface ProjectileState {
  readonly id: number;
  readonly owner: ProjectileOwner;
  readonly kind: ProjectileKind;
  readonly position: Vec2;
  readonly direction: Vec2;
  readonly speed: number;
  readonly radius: number;
  rangeRemaining: number;
  readonly damage: number;
  readonly targetEnemyId: number | null;
  nearMissed: boolean;
  hitEnemyIds: number[];
}

export interface TelegraphState {
  readonly id: number;
  readonly shape: 'CIRCLE' | 'LINE';
  readonly origin: Vec2;
  readonly direction: Vec2;
  readonly radius: number;
  readonly width: number;
  readonly length: number;
  readonly progress: number;
}

export type SimEvent =
  | { type: 'BLINK'; from: { x: number; z: number }; to: { x: number; z: number } }
  | { type: 'FLASH'; from: { x: number; z: number }; to: { x: number; z: number } }
  | { type: 'HIT'; x: number; z: number; damage: number; kind: ProjectileKind; isWDetonation: boolean }
  | { type: 'PLAYER_HIT'; x: number; z: number; damage: number }
  | { type: 'ENEMY_DEATH'; x: number; z: number }
  | { type: 'DODGE'; x: number; z: number }
  | { type: 'WAVE_START'; wave: number }
  | { type: 'W_MARK'; x: number; z: number }
  | { type: 'W_DETONATE'; x: number; z: number; bonusDamage: number };

export interface GameState {
  tick: number;
  elapsedTime: number;
  phase: GamePhase;
  mode: GameMode;
  difficulty: Difficulty;
  startLevel: number;
  autoLevelUp: boolean;
  wave: number;
  kills: number;
  dodges: number;
  readonly arena: ArenaConfig;
  readonly player: PlayerState;
  readonly enemies: EnemyState[];
  readonly projectiles: ProjectileState[];
  readonly telegraphs: TelegraphState[];
}

export type GameCommand =
  | { type: 'RIGHT_CLICK'; target: { x: number; z: number } }
  | { type: 'ATTACK_MOVE'; target: { x: number; z: number } }
  | { type: 'STOP' }
  | { type: 'CAST'; spell: SpellKey; target: { x: number; z: number } }
  | { type: 'RESTART' };

export interface SimContext {
  allocateId(): number;
  emit(event: SimEvent): void;
  clampToArena(x: number, z: number, entityRadius: number): Vec2;
  grantPassiveStack(): void;
  damagePlayer(amount: number): void;
  grantXp(amount: number): void;
}