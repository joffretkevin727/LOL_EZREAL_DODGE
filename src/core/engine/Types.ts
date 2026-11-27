import { Vec2 } from '../math/Vec2';

/**
 * Convention d'échelle : 1 unité monde = 100 unités League of Legends.
 * Ex: vitesse de déplacement ~350 LoL = 3.5 à 4.5 u/s ; hitbox Ezreal ~65 LoL = 0.65 u.
 */
export type AnimState = 'IDLE' | 'MOVE';

export interface ArenaConfig {
  readonly radius: number;
}

export interface PlayerState {
  readonly position: Vec2;
  readonly targetPosition: Vec2 | null;
  facingAngle: number; // radians, 0 = +Z
  readonly radius: number;
  readonly moveSpeed: number;
  readonly turnSpeed: number;
  animState: AnimState;
}

export interface GameState {
  tick: number;
  elapsedTime: number;
  readonly arena: ArenaConfig;
  readonly player: PlayerState;
}

export type GameCommand =
  | { type: 'MOVE'; target: { x: number; z: number } }
  | { type: 'STOP' };