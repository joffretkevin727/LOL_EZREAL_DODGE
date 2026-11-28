import { Vec2 } from '../math/Vec2';
import { EnemyKind, EnemyState, GameState } from './Types';

const DIFF_MULT = {
  EASY: { hp: 0.75, speed: 0.85, windup: 1.25, spawnRate: 1.2 },
  NORMAL: { hp: 1.0, speed: 1.0, windup: 1.0, spawnRate: 1.0 },
  HARD: { hp: 1.25, speed: 1.12, windup: 0.82, spawnRate: 0.85 },
  CHALLENGER: { hp: 1.45, speed: 1.22, windup: 0.68, spawnRate: 0.72 },
} as const;

export class WaveDirector {
  private spawnQueue: EnemyKind[] = [];
  private spawnTimer = 0;
  private intermissionTimer = 1.0;


  public reset(): void {
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.intermissionTimer = 0.8;
  }

  public update(
    dt: number,
    state: GameState,
    allocateId: () => number,
    onWaveStart: (wave: number) => void
  ): void {
    if (state.mode === 'SANDBOX') return;
    // 1. Si la vague en cours est terminée, on attend brièvement avant la suivante
    if (this.spawnQueue.length === 0 && state.enemies.length === 0) {
      this.intermissionTimer -= dt;
      if (this.intermissionTimer <= 0) {
        state.wave += 1;
        this.buildWaveQueue(state.wave, state.mode);
        this.spawnTimer = Math.max(0.35, (1.35 - state.wave * 0.08) * DIFF_MULT[state.difficulty].spawnRate);
        this.intermissionTimer = 2.0;
        onWaveStart(state.wave);
      }
      return;
    }

    // 2. Spawn progressif des ennemis de la vague
    if (this.spawnQueue.length > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const kind = this.spawnQueue.shift()!;
        state.enemies.push(this.createEnemy(kind, state, allocateId()));
        this.spawnTimer = Math.max(0.45, 1.35 - state.wave * 0.08);
      }
    }
  }

  private buildWaveQueue(wave: number, mode: GameState['mode']): void {
    const meleeCount = mode === 'PURE_DODGE' ? 0 : 1 + Math.floor(wave * 0.8);
    const rangedCount = mode === 'PURE_DODGE' ? 2 + wave : 1 + wave;
    const list: EnemyKind[] = [];

    for (let i = 0; i < meleeCount; i++) list.push('MELEE');
    for (let i = 0; i < rangedCount; i++) list.push('RANGED');

    // Mélange simple pour alterner poursuiveurs et tireurs
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }

    this.spawnQueue = list;
  }

  private createEnemy(kind: EnemyKind, state: GameState, id: number): EnemyState {
    // Spawn sur le bord de l'arène, loin du joueur si possible
    let angle = Math.random() * Math.PI * 2;
    const spawnR = state.arena.radius - 1.1;

    for (let attempt = 0; attempt < 5; attempt++) {
      const candidateX = Math.cos(angle) * spawnR;
      const candidateZ = Math.sin(angle) * spawnR;
      if (state.player.position.distanceTo({ x: candidateX, z: candidateZ }) > 9) {
        break;
      }
      angle = Math.random() * Math.PI * 2;
    }

    const pos = new Vec2(Math.cos(angle) * spawnR, Math.sin(angle) * spawnR);
    const speedScale = (1 + Math.min(0.35, (state.wave - 1) * 0.04)) * DIFF_MULT[state.difficulty].speed;

    if (kind === 'MELEE') {
      const maxHp: number =Math.round((230 + (state.wave - 1) * 30) * DIFF_MULT[state.difficulty].hp);
      return {
        id,
        kind: 'MELEE',
        position: pos,
        facingAngle: Vec2.angleBetween(pos, state.player.position),
        radius: 0.72,
        hp: maxHp,
        maxHp,
        moveSpeed: 3.45 * speedScale,
        attackRange: 2.0,
        attackCooldown: 0.8,
        aiState: 'CHASE',
        windupTimer: 0,
        windupDuration: 0.55 * DIFF_MULT[state.difficulty].windup,
        aimPoint: new Vec2(0, 0),
        wMarkTimer: 0,
        hitFlashTimer: 0,
      };
    }

    // RANGED (tireur de skillshots)
    const maxHp: number = Math.round((175 + (state.wave - 1) * 20) * DIFF_MULT[state.difficulty].hp);
    return {
      id,
      kind: 'RANGED',
      position: pos,
      facingAngle: Vec2.angleBetween(pos, state.player.position),
      radius: 0.65,
      hp: maxHp,
      maxHp,
      moveSpeed: 2.55 * speedScale,
      attackRange: 10.5,
      attackCooldown: 1.1,
      aiState: 'CHASE',
      windupTimer: 0,
      windupDuration: 0.72 * DIFF_MULT[state.difficulty].windup,
      aimPoint: new Vec2(0, 0),
      wMarkTimer: 0,
      hitFlashTimer: 0,
    };
  }
}