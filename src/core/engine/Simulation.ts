import { Vec2 } from '../math/Vec2';
import { EnemySystem } from '../systems/EnemySystem';
import { PlayerSystem } from '../systems/PlayerSystem';
import { ProjectileSystem } from '../systems/ProjectileSystem';
import { SPELL_CONFIG } from './Config';
import { GameCommand, GameState, SimContext, SimEvent } from './Types';
import { WaveDirector } from './WaveDirector';
import { Difficulty, GameMode } from './Types';
import { getStatsForLevel, MAX_LEVEL } from './Leveling';

export class Simulation implements SimContext {
  public readonly state: GameState;
  private readonly waveDirector = new WaveDirector();
  private readonly playerSystem = new PlayerSystem();
  private readonly enemySystem = new EnemySystem();
  private readonly projectileSystem = new ProjectileSystem();

  private commandQueue: GameCommand[] = [];
  private events: SimEvent[] = [];
  private nextEntityId = 1;

  constructor() {
    this.state = this.createInitialState();
  }

  public startGame(
    mode: GameMode,
    difficulty: Difficulty,
    startLevel = 1,
    autoLevelUp = true
  ): void {
    this.state.mode = mode;
    this.state.difficulty = difficulty;
    this.state.startLevel = Math.max(1, Math.min(MAX_LEVEL, startLevel));
    this.state.autoLevelUp = autoLevelUp;
    this.reset();
  }

  public setPhase(phase: GameState['phase']): void {
    this.state.phase = phase;
  }

  public togglePause(): void {
    if (this.state.phase === 'PLAYING') this.state.phase = 'PAUSED';
    else if (this.state.phase === 'PAUSED') this.state.phase = 'PLAYING';
  }

  public allocateId(): number {
    return this.nextEntityId++;
  }

  public emit(event: SimEvent): void {
    this.events.push(event);
  }

  public clampToArena(x: number, z: number, entityRadius: number): Vec2 {
    const maxR = Math.max(0, this.state.arena.radius - entityRadius);
    const dist = Math.hypot(x, z);
    if (dist <= maxR || dist === 0) return new Vec2(x, z);
    const scale = maxR / dist;
    return new Vec2(x * scale, z * scale);
  }

  public grantPassiveStack(): void {
    const { player } = this.state;
    player.passiveStacks = Math.min(player.passiveMaxStacks, player.passiveStacks + 1);
    player.passiveTimer = player.passiveDuration;
  }

  public damagePlayer(amount: number): void {
    const { player } = this.state;
    player.hp = Math.max(0, player.hp - amount);
    player.hitFlashTimer = 0.22;
    this.emit({ type: 'PLAYER_HIT', x: player.position.x, z: player.position.z, damage: amount });
    if (player.hp <= 0) this.state.phase = 'GAME_OVER';
  }

  public getEffectiveAttackSpeed(): number {
    return this.playerSystem.getEffectiveAttackSpeed(this.state);
  }

  public enqueueCommand(command: GameCommand): void {
    this.commandQueue.push(command);
  }

  public drainEvents(): SimEvent[] {
    if (this.events.length === 0) return [];
    const copy = this.events;
    this.events = [];
    return copy;
  }

  public reset(): void {
    const fresh = this.createInitialState();
    this.state.tick = 0;
    this.state.elapsedTime = 0;
    this.state.phase = 'PLAYING';
    this.state.wave = 0;
    this.state.kills = 0;
    this.state.dodges = 0;
    Object.assign(this.state.player, fresh.player);
    this.state.player.position.set(0, 0);
    this.state.player.cooldowns.Q = 0;
    this.state.player.cooldowns.W = 0;
    this.state.player.cooldowns.E = 0;
    this.state.player.cooldowns.R = 0;
    this.state.player.cooldowns.FLASH = 0;
    this.state.player.attackMoveTarget = null;
    this.state.enemies.length = 0;
    this.state.projectiles.length = 0;
    this.state.telegraphs.length = 0;
    this.commandQueue.length = 0;
    this.events.length = 0;
    this.waveDirector.reset();
    if (this.state.mode === 'SANDBOX') {
      const dummyPos = [
        { x: 0, z: -4 },
        { x: -5, z: -2.5 },
        { x: 5, z: -2.5 },
      ];
      for (const p of dummyPos) {
        this.state.enemies.push({
          id: this.allocateId(),
          kind: 'RANGED',
          position: new Vec2(p.x, p.z),
          facingAngle: 0,
          radius: 0.72,
          hp: 2000,
          maxHp: 2000,
          moveSpeed: 0,
          attackRange: 0,
          attackCooldown: 999,
          aiState: 'CHASE',
          windupTimer: 0,
          windupDuration: 1,
          aimPoint: new Vec2(0, 0),
          wMarkTimer: 0,
          hitFlashTimer: 0,
        });
      }
    }
  }

  public step(dt: number): void {
    if (this.state.phase === 'MENU' || this.state.phase === 'PAUSED') {
      this.commandQueue.length = 0;
      return;
    }
    if (this.state.phase === 'GAME_OVER') {
      for (const cmd of this.commandQueue) {
        if (cmd.type === 'RESTART') {
          this.reset();
          break;
        }
      }
      this.commandQueue.length = 0;
      return;
    }

    this.playerSystem.updateTimers(dt, this.state);

    for (const cmd of this.commandQueue) {
      if (cmd.type === 'RESTART') {
        this.reset();
        return;
      }
      this.playerSystem.applyCommand(cmd, this.state, this);
    }
    this.commandQueue.length = 0;

    this.playerSystem.updatePendingCast(dt, this.state, this);
    this.playerSystem.updateMovementAndAutoAttack(dt, this.state, this);

    this.waveDirector.update(
      dt,
      this.state,
      () => this.allocateId(),
      (wave) => this.emit({ type: 'WAVE_START', wave })
    );

    this.enemySystem.update(dt, this.state, this);
    this.projectileSystem.update(dt, this.state, this);

    this.state.tick += 1;
    this.state.elapsedTime += dt;
  }

  private createInitialState(): GameState {
    const stats = getStatsForLevel(this.state?.startLevel ?? 1);
    return {
      tick: 0,
      elapsedTime: 0,
      phase: 'MENU',
      mode: 'SURVIVAL',
      difficulty: 'NORMAL',
      startLevel: 1,
      autoLevelUp: true,
      wave: 0,
      kills: 0,
      dodges: 0,
      arena: { radius: 18 },
      player: {
        hp: stats.maxHp,
        maxHp: stats.maxHp,
        level: this.state?.startLevel ?? 1,
        xp: 0,
        xpToNext: stats.xpToNext,
        mana: stats.maxMana,
        maxMana: stats.maxMana,
        manaRegen: stats.manaRegen,
        ad: stats.ad,
        abilityHaste: stats.abilityHaste,
        baseAttackSpeed: stats.baseAttackSpeed,
        position: new Vec2(0, 0),
        targetPosition: null,
        attackMoveTarget: null,
        targetEnemyId: null,
        facingAngle: 0,
        radius: 0.65,
        moveSpeed: 5.3,
        turnSpeed: 18,
        hitFlashTimer: 0,
        attackRange: 5.5,
        attackCooldown: 0,
        passiveStacks: 0,
        passiveTimer: 0,
        passiveMaxStacks: 5,
        passiveDuration: 6.0,
        cooldowns: { Q: 0, W: 0, E: 0, R: 0, FLASH: 0 },
        maxCooldowns: {
          Q: SPELL_CONFIG.Q.cd,
          W: SPELL_CONFIG.W.cd,
          E: SPELL_CONFIG.E.cd,
          R: SPELL_CONFIG.R.cd,
          FLASH: SPELL_CONFIG.FLASH.cd,
        },
        pendingCast: null,
        animState: 'IDLE',
        animTimer: 0,
      },
      enemies: [],
      projectiles: [],
      telegraphs: [],
    };
  }

  public grantXp(amount: number): void {
    if (!this.state.autoLevelUp) return;
    const { player } = this.state;
    if (player.level >= MAX_LEVEL) return;

    player.xp += amount;
    while (player.xp >= player.xpToNext && player.level < MAX_LEVEL) {
      player.xp -= player.xpToNext;
      player.level += 1;
      const stats = getStatsForLevel(player.level);
      const hpDiff = stats.maxHp - player.maxHp;
      const manaDiff = stats.maxMana - player.maxMana;
      player.maxHp = stats.maxHp;
      player.hp = Math.min(player.maxHp, player.hp + Math.max(0, hpDiff));
      player.maxMana = stats.maxMana;
      player.mana = Math.min(player.maxMana, player.mana + Math.max(0, manaDiff));
      player.manaRegen = stats.manaRegen;
      player.ad = stats.ad;
      player.baseAttackSpeed = stats.baseAttackSpeed;
      player.abilityHaste = stats.abilityHaste;
      player.xpToNext = stats.xpToNext;
    }
    if (player.level >= MAX_LEVEL) player.xp = 0;
  }
}