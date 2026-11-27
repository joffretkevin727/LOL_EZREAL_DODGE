import { Vec2, lerpAngle } from '../math/Vec2';
import {
  EnemyState,
  GameCommand,
  GameState,
  ProjectileState,
  SimEvent,
  SpellKey,
} from './Types';
import { WaveDirector } from './WaveDirector';

const STOP_EPSILON = 0.05;

const SPELL_CONFIG = {
  Q: { cd: 4.5, castTime: 0.18, range: 11.5, speed: 22, radius: 0.45, damage: 95, cdrOnHit: 1.5 },
  W: { cd: 8.0, castTime: 0.18, range: 11.5, speed: 17, radius: 0.65, markDuration: 4.0, bonusDamage: 120 },
  E: { cd: 13.0, castTime: 0.16, blinkRange: 4.8, boltRange: 7.5, boltSpeed: 24, boltRadius: 0.35, damage: 85 },
  AA: { speed: 20, radius: 0.25, damage: 65 },
} as const;

const ENEMY_ATTACK = {
  MELEE_SLAM_RADIUS: 1.65,
  MELEE_DAMAGE: 125,
  MELEE_CD: 1.6,
  RANGED_SPEED: 14.5,
  RANGED_RANGE: 13.5,
  RANGED_RADIUS: 0.42,
  RANGED_DAMAGE: 115,
  RANGED_CD: 2.3,
} as const;

export class Simulation {
  public readonly state: GameState;
  private readonly waveDirector = new WaveDirector();
  private commandQueue: GameCommand[] = [];
  private events: SimEvent[] = [];
  private nextEntityId = 1;

  constructor() {
    this.state = this.createInitialState();
  }

  private createInitialState(): GameState {
    return {
      tick: 0,
      elapsedTime: 0,
      phase: 'PLAYING',
      wave: 0,
      kills: 0,
      dodges: 0,
      arena: { radius: 18 },
      player: {
        position: new Vec2(0, 0),
        targetPosition: null,
        targetEnemyId: null,
        facingAngle: 0,
        radius: 0.65,
        moveSpeed: 5.3,
        turnSpeed: 18,
        hp: 650,
        maxHp: 650,
        hitFlashTimer: 0,
        attackRange: 5.5,
        baseAttackSpeed: 0.85,
        attackCooldown: 0,
        passiveStacks: 0,
        passiveTimer: 0,
        passiveMaxStacks: 5,
        passiveDuration: 6.0,
        cooldowns: { Q: 0, W: 0, E: 0 },
        maxCooldowns: { Q: SPELL_CONFIG.Q.cd, W: SPELL_CONFIG.W.cd, E: SPELL_CONFIG.E.cd },
        pendingCast: null,
        animState: 'IDLE',
        animTimer: 0,
      },
      enemies: [],
      projectiles: [],
      telegraphs: [],
    };
  }

  public reset(): void {
    const fresh = this.createInitialState();
    this.state.tick = fresh.tick;
    this.state.elapsedTime = fresh.elapsedTime;
    this.state.phase = 'PLAYING';
    this.state.wave = 0;
    this.state.kills = 0;
    this.state.dodges = 0;
    Object.assign(this.state.player, fresh.player);
    this.state.player.position.set(0, 0);
    this.state.player.cooldowns.Q = 0;
    this.state.player.cooldowns.W = 0;
    this.state.player.cooldowns.E = 0;
    this.state.enemies.length = 0;
    this.state.projectiles.length = 0;
    this.state.telegraphs.length = 0;
    this.commandQueue.length = 0;
    this.events.length = 0;
    this.waveDirector.reset();
  }

  public getEffectiveAttackSpeed(): number {
    const { player } = this.state;
    return player.baseAttackSpeed * (1 + player.passiveStacks * 0.1);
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

  public step(dt: number): void {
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

    this.updateTimers(dt);
    this.processCommands();
    this.updatePendingCast(dt);
    this.updatePlayerMovementAndAutoAttack(dt);

    this.waveDirector.update(
      dt,
      this.state,
      () => this.nextEntityId++,
      (wave) => this.events.push({ type: 'WAVE_START', wave })
    );

    this.updateEnemiesAI(dt);
    this.updateProjectiles(dt);

    this.state.tick += 1;
    this.state.elapsedTime += dt;
  }

  private updateTimers(dt: number): void {
    const { player } = this.state;

    player.attackCooldown = Math.max(0, player.attackCooldown - dt);
    player.cooldowns.Q = Math.max(0, player.cooldowns.Q - dt);
    player.cooldowns.W = Math.max(0, player.cooldowns.W - dt);
    player.cooldowns.E = Math.max(0, player.cooldowns.E - dt);
    player.hitFlashTimer = Math.max(0, player.hitFlashTimer - dt);

    if (player.passiveTimer > 0) {
      player.passiveTimer = Math.max(0, player.passiveTimer - dt);
      if (player.passiveTimer === 0) player.passiveStacks = 0;
    }

    if (player.animTimer > 0) {
      player.animTimer = Math.max(0, player.animTimer - dt);
    }
  }

  private processCommands(): void {
    const { player } = this.state;

    for (const cmd of this.commandQueue) {
      if (cmd.type === 'RESTART') {
        this.reset();
        return;
      } else if (cmd.type === 'STOP') {
        player.targetPosition = null;
        player.targetEnemyId = null;
        if (!player.pendingCast) player.animState = 'IDLE';
      } else if (cmd.type === 'RIGHT_CLICK') {
        const clickedEnemy = this.findEnemyAt(cmd.target.x, cmd.target.z, 0.5);
        if (clickedEnemy) {
          player.targetEnemyId = clickedEnemy.id;
          player.targetPosition = null;
        } else {
          player.targetEnemyId = null;
          player.targetPosition = this.clampToArena(cmd.target.x, cmd.target.z, player.radius);
        }
      } else if (cmd.type === 'CAST') {
        this.tryStartCast(cmd.spell, cmd.target);
      }
    }

    this.commandQueue.length = 0;
  }

  private tryStartCast(spell: SpellKey, target: { x: number; z: number }): void {
    const { player } = this.state;
    if (player.pendingCast || player.cooldowns[spell] > 0) return;

    const castTime = SPELL_CONFIG[spell].castTime;
    player.facingAngle = Vec2.angleBetween(player.position, target);
    player.targetPosition = null;
    player.pendingCast = {
      spell,
      target: new Vec2(target.x, target.z),
      remainingTime: castTime,
    };
    player.animState = spell === 'Q' ? 'CAST_Q' : spell === 'W' ? 'CAST_W' : 'CAST_E';
    player.animTimer = castTime + 0.12;
  }

  private updatePendingCast(dt: number): void {
    const { player } = this.state;
    if (!player.pendingCast) return;

    player.pendingCast.remainingTime -= dt;
    if (player.pendingCast.remainingTime > 0) return;

    const { spell, target } = player.pendingCast;
    player.pendingCast = null;
    player.cooldowns[spell] = player.maxCooldowns[spell];

    if (spell === 'Q') {
      this.firePlayerSkillshot('Q', target, SPELL_CONFIG.Q.speed, SPELL_CONFIG.Q.range, SPELL_CONFIG.Q.radius, SPELL_CONFIG.Q.damage);
    } else if (spell === 'W') {
      this.firePlayerSkillshot('W', target, SPELL_CONFIG.W.speed, SPELL_CONFIG.W.range, SPELL_CONFIG.W.radius, 0);
    } else if (spell === 'E') {
      this.executeArcaneShift(target);
    }
  }

  private executeArcaneShift(cursorTarget: Vec2): void {
    const { player } = this.state;
    const from = { x: player.position.x, z: player.position.z };

    const dx = cursorTarget.x - player.position.x;
    const dz = cursorTarget.z - player.position.z;
    const dist = Math.hypot(dx, dz);
    const maxBlink = SPELL_CONFIG.E.blinkRange;

    let destX = cursorTarget.x;
    let destZ = cursorTarget.z;
    if (dist > maxBlink && dist > 0) {
      const scale = maxBlink / dist;
      destX = player.position.x + dx * scale;
      destZ = player.position.z + dz * scale;
    }

    const clamped = this.clampToArena(destX, destZ, player.radius);
    player.position.copy(clamped);
    this.events.push({ type: 'BLINK', from, to: { x: clamped.x, z: clamped.z } });

    const targetEnemy = this.findArcaneShiftTarget(SPELL_CONFIG.E.boltRange);
    if (targetEnemy) {
      player.facingAngle = Vec2.angleBetween(player.position, targetEnemy.position);
      this.spawnHomingProjectile(
        'E_BOLT',
        targetEnemy,
        SPELL_CONFIG.E.boltSpeed,
        SPELL_CONFIG.E.boltRadius,
        SPELL_CONFIG.E.damage
      );
    }
  }

  private findArcaneShiftTarget(range: number): EnemyState | null {
    const { player, enemies } = this.state;
    let bestMarked: EnemyState | null = null;
    let bestMarkedDist = Infinity;
    let bestAny: EnemyState | null = null;
    let bestAnyDist = Infinity;

    for (const enemy of enemies) {
      const d = player.position.distanceTo(enemy.position);
      if (d > range + enemy.radius) continue;

      if (enemy.wMarkTimer > 0 && d < bestMarkedDist) {
        bestMarked = enemy;
        bestMarkedDist = d;
      }
      if (d < bestAnyDist) {
        bestAny = enemy;
        bestAnyDist = d;
      }
    }

    return bestMarked ?? bestAny;
  }

  private updatePlayerMovementAndAutoAttack(dt: number): void {
    const { player } = this.state;
    if (player.pendingCast) return;

    if (player.targetEnemyId !== null) {
      const enemy = this.state.enemies.find((e) => e.id === player.targetEnemyId);
      if (!enemy) {
        player.targetEnemyId = null;
      } else {
        const dist = player.position.distanceTo(enemy.position);
        const effectiveRange = player.attackRange + enemy.radius;

        if (dist <= effectiveRange) {
          const desiredAngle = Vec2.angleBetween(player.position, enemy.position);
          player.facingAngle = lerpAngle(player.facingAngle, desiredAngle, player.turnSpeed * dt);

          if (player.attackCooldown <= 0) {
            player.attackCooldown = 1 / this.getEffectiveAttackSpeed();
            player.animState = 'ATTACK';
            player.animTimer = 0.22;
            this.spawnHomingProjectile(
              'AA',
              enemy,
              SPELL_CONFIG.AA.speed,
              SPELL_CONFIG.AA.radius,
              SPELL_CONFIG.AA.damage
            );
          } else if (player.animTimer <= 0) {
            player.animState = 'IDLE';
          }
          return;
        }

        this.movePlayerTowards(enemy.position, dt);
        return;
      }
    }

    if (!player.targetPosition) {
      if (player.animTimer <= 0) player.animState = 'IDLE';
      return;
    }

    const dist = player.position.distanceTo(player.targetPosition);
    if (dist <= STOP_EPSILON) {
      player.position.copy(player.targetPosition);
      player.targetPosition = null;
      if (player.animTimer <= 0) player.animState = 'IDLE';
      return;
    }

    this.movePlayerTowards(player.targetPosition, dt);
  }

  private movePlayerTowards(target: Vec2, dt: number): void {
    const { player } = this.state;
    const dx = target.x - player.position.x;
    const dz = target.z - player.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= 0.0001) return;

    const desiredAngle = Vec2.angleBetween(player.position, target);
    player.facingAngle = lerpAngle(player.facingAngle, desiredAngle, player.turnSpeed * dt);

    const stepDist = Math.min(dist, player.moveSpeed * dt);
    player.position.x += (dx / dist) * stepDist;
    player.position.z += (dz / dist) * stepDist;
    if (player.animTimer <= 0) player.animState = 'MOVE';
  }

  private updateEnemiesAI(dt: number): void {
    const { enemies, player, telegraphs } = this.state;
    telegraphs.length = 0;

    for (const enemy of enemies) {
      if (enemy.wMarkTimer > 0) enemy.wMarkTimer = Math.max(0, enemy.wMarkTimer - dt);
      if (enemy.hitFlashTimer > 0) enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
      if (enemy.attackCooldown > 0) enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);

      const distToPlayer = enemy.position.distanceTo(player.position);

      if (enemy.aiState === 'WINDUP') {
        enemy.windupTimer -= dt;
        const progress = 1 - Math.max(0, enemy.windupTimer) / enemy.windupDuration;

        if (enemy.kind === 'MELEE') {
          telegraphs.push({
            id: enemy.id,
            shape: 'CIRCLE',
            origin: enemy.aimPoint,
            direction: new Vec2(0, 1),
            radius: ENEMY_ATTACK.MELEE_SLAM_RADIUS,
            width: 0,
            length: 0,
            progress,
          });
        } else {
          const dx = enemy.aimPoint.x - enemy.position.x;
          const dz = enemy.aimPoint.z - enemy.position.z;
          const len = Math.hypot(dx, dz) || 1;
          telegraphs.push({
            id: enemy.id,
            shape: 'LINE',
            origin: enemy.position,
            direction: new Vec2(dx / len, dz / len),
            radius: 0,
            width: ENEMY_ATTACK.RANGED_RADIUS * 2.1,
            length: ENEMY_ATTACK.RANGED_RANGE,
            progress,
          });
        }

        if (enemy.windupTimer <= 0) {
          this.resolveEnemyAttack(enemy);
          enemy.aiState = 'CHASE';
        }
        continue;
      }

      // État CHASE
      const desiredAngle = Vec2.angleBetween(enemy.position, player.position);
      enemy.facingAngle = lerpAngle(enemy.facingAngle, desiredAngle, 10 * dt);

      if (distToPlayer <= enemy.attackRange && enemy.attackCooldown <= 0) {
        enemy.aiState = 'WINDUP';
        enemy.windupTimer = enemy.windupDuration;
        enemy.aimPoint.copy(player.position);
        continue;
      }

      // Déplacement vers Ezreal (les tireurs s'arrêtent à portée confortable)
      const desiredStopDist = enemy.kind === 'RANGED' ? enemy.attackRange * 0.85 : enemy.radius + player.radius + 0.4;
      if (distToPlayer > desiredStopDist) {
        const dx = (player.position.x - enemy.position.x) / distToPlayer;
        const dz = (player.position.z - enemy.position.z) / distToPlayer;
        enemy.position.x += dx * enemy.moveSpeed * dt;
        enemy.position.z += dz * enemy.moveSpeed * dt;
      }
    }

    // Légère séparation entre robots pour éviter qu'ils ne se superposent
    for (let i = 0; i < enemies.length; i++) {
      for (let j = i + 1; j < enemies.length; j++) {
        const a = enemies[i];
        const b = enemies[j];
        const dx = b.position.x - a.position.x;
        const dz = b.position.z - a.position.z;
        const dist = Math.hypot(dx, dz);
        const minDist = a.radius + b.radius + 0.2;
        if (dist > 0.001 && dist < minDist) {
          const push = (minDist - dist) * 0.5;
          const nx = dx / dist;
          const nz = dz / dist;
          a.position.x -= nx * push;
          a.position.z -= nz * push;
          b.position.x += nx * push;
          b.position.z += nz * push;
        }
      }
    }
  }

  private resolveEnemyAttack(enemy: EnemyState): void {
    const { player } = this.state;

    if (enemy.kind === 'MELEE') {
      enemy.attackCooldown = ENEMY_ATTACK.MELEE_CD;
      const dist = player.position.distanceTo(enemy.aimPoint);
      if (dist <= ENEMY_ATTACK.MELEE_SLAM_RADIUS + player.radius * 0.5) {
        this.damagePlayer(ENEMY_ATTACK.MELEE_DAMAGE);
      } else if (dist <= ENEMY_ATTACK.MELEE_SLAM_RADIUS + 2.2) {
        this.state.dodges += 1;
        this.events.push({ type: 'DODGE', x: player.position.x, z: player.position.z });
      }
      return;
    }

    // RANGED : tir de skillshot linéaire
    enemy.attackCooldown = ENEMY_ATTACK.RANGED_CD;
    const dx = enemy.aimPoint.x - enemy.position.x;
    const dz = enemy.aimPoint.z - enemy.position.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = dx / len;
    const nz = dz / len;

    this.state.projectiles.push({
      id: this.nextEntityId++,
      owner: 'ENEMY',
      kind: 'ENEMY_BOLT',
      position: new Vec2(enemy.position.x + nx * 0.6, enemy.position.z + nz * 0.6),
      direction: new Vec2(nx, nz),
      speed: ENEMY_ATTACK.RANGED_SPEED,
      radius: ENEMY_ATTACK.RANGED_RADIUS,
      rangeRemaining: ENEMY_ATTACK.RANGED_RANGE,
      damage: ENEMY_ATTACK.RANGED_DAMAGE,
      targetEnemyId: null,
      nearMissed: false,
    });
  }

  private damagePlayer(amount: number): void {
    const { player } = this.state;
    player.hp = Math.max(0, player.hp - amount);
    player.hitFlashTimer = 0.22;
    this.events.push({ type: 'PLAYER_HIT', x: player.position.x, z: player.position.z, damage: amount });

    if (player.hp <= 0) {
      this.state.phase = 'GAME_OVER';
    }
  }

  private firePlayerSkillshot(
    kind: 'Q' | 'W',
    target: Vec2,
    speed: number,
    range: number,
    radius: number,
    damage: number
  ): void {
    const { player } = this.state;
    let dx = target.x - player.position.x;
    let dz = target.z - player.position.z;
    const len = Math.hypot(dx, dz);

    if (len < 0.001) {
      dx = Math.sin(player.facingAngle);
      dz = Math.cos(player.facingAngle);
    } else {
      dx /= len;
      dz /= len;
    }

    this.state.projectiles.push({
      id: this.nextEntityId++,
      owner: 'PLAYER',
      kind,
      position: new Vec2(player.position.x + dx * 0.5, player.position.z + dz * 0.5),
      direction: new Vec2(dx, dz),
      speed,
      radius,
      rangeRemaining: range,
      damage,
      targetEnemyId: null,
      nearMissed: false,
    });
  }

  private spawnHomingProjectile(
    kind: 'AA' | 'E_BOLT',
    target: EnemyState,
    speed: number,
    radius: number,
    damage: number
  ): void {
    const { player } = this.state;
    const dx = target.position.x - player.position.x;
    const dz = target.position.z - player.position.z;
    const len = Math.hypot(dx, dz) || 1;

    this.state.projectiles.push({
      id: this.nextEntityId++,
      owner: 'PLAYER',
      kind,
      position: new Vec2(player.position.x, player.position.z),
      direction: new Vec2(dx / len, dz / len),
      speed,
      radius,
      rangeRemaining: 30,
      damage,
      targetEnemyId: target.id,
      nearMissed: false,
    });
  }

  private updateProjectiles(dt: number): void {
    const { projectiles, enemies, player } = this.state;

    for (let i = projectiles.length - 1; i >= 0; i--) {
      const proj = projectiles[i];

      // 1. Projectiles ennemis -> collision avec Ezreal + détection d'esquive
      if (proj.owner === 'ENEMY') {
        const step = proj.speed * dt;
        proj.position.x += proj.direction.x * step;
        proj.position.z += proj.direction.z * step;
        proj.rangeRemaining -= step;

        const distToPlayer = proj.position.distanceTo(player.position);
        if (distToPlayer <= proj.radius + player.radius * 0.85) {
          this.damagePlayer(proj.damage);
          projectiles.splice(i, 1);
          continue;
        }

        if (distToPlayer <= proj.radius + player.radius + 1.55) {
          proj.nearMissed = true;
        }

        if (proj.rangeRemaining <= 0) {
          if (proj.nearMissed) {
            this.state.dodges += 1;
            this.events.push({ type: 'DODGE', x: player.position.x, z: player.position.z });
          }
          projectiles.splice(i, 1);
        }
        continue;
      }

      // 2. Projectiles joueur guidés (AA / E_BOLT)
      if (proj.targetEnemyId !== null) {
        const target = enemies.find((e) => e.id === proj.targetEnemyId);
        if (!target) {
          projectiles.splice(i, 1);
          continue;
        }
        const dx = target.position.x - proj.position.x;
        const dz = target.position.z - proj.position.z;
        const dist = Math.hypot(dx, dz);
        const step = proj.speed * dt;

        if (dist <= step + target.radius * 0.6) {
          this.resolvePlayerProjectileHit(proj, target);
          projectiles.splice(i, 1);
          continue;
        }

        proj.direction.set(dx / dist, dz / dist);
        proj.position.x += proj.direction.x * step;
        proj.position.z += proj.direction.z * step;
      } else {
        // 3. Skillshots joueur (Q / W)
        const step = proj.speed * dt;
        proj.position.x += proj.direction.x * step;
        proj.position.z += proj.direction.z * step;
        proj.rangeRemaining -= step;

        let hitEnemy: EnemyState | null = null;
        for (const enemy of enemies) {
          if (proj.position.distanceTo(enemy.position) <= proj.radius + enemy.radius) {
            hitEnemy = enemy;
            break;
          }
        }

        if (hitEnemy) {
          this.resolvePlayerProjectileHit(proj, hitEnemy);
          projectiles.splice(i, 1);
          continue;
        }

        if (proj.rangeRemaining <= 0) {
          projectiles.splice(i, 1);
        }
      }
    }
  }

  private resolvePlayerProjectileHit(proj: ProjectileState, enemy: EnemyState): void {
    const { player } = this.state;

    if (proj.kind === 'W') {
      enemy.wMarkTimer = SPELL_CONFIG.W.markDuration;
      this.grantPassiveStack();
      this.events.push({ type: 'W_MARK', x: enemy.position.x, z: enemy.position.z });
      return;
    }

    let totalDamage = proj.damage;
    let detonated = false;

    if (enemy.wMarkTimer > 0) {
      enemy.wMarkTimer = 0;
      detonated = true;
      totalDamage += SPELL_CONFIG.W.bonusDamage;
      this.grantPassiveStack();
      this.events.push({
        type: 'W_DETONATE',
        x: enemy.position.x,
        z: enemy.position.z,
        bonusDamage: SPELL_CONFIG.W.bonusDamage,
      });
    }

    if (proj.kind === 'Q') {
      player.cooldowns.Q = Math.max(0, player.cooldowns.Q - SPELL_CONFIG.Q.cdrOnHit);
      player.cooldowns.W = Math.max(0, player.cooldowns.W - SPELL_CONFIG.Q.cdrOnHit);
      player.cooldowns.E = Math.max(0, player.cooldowns.E - SPELL_CONFIG.Q.cdrOnHit);
      this.grantPassiveStack();
    } else if (proj.kind === 'E_BOLT') {
      this.grantPassiveStack();
    }

    enemy.hp -= totalDamage;
    enemy.hitFlashTimer = 0.14;

    this.events.push({
      type: 'HIT',
      x: enemy.position.x,
      z: enemy.position.z,
      damage: totalDamage,
      kind: proj.kind,
      isWDetonation: detonated,
    });

    if (enemy.hp <= 0) {
      const idx = this.state.enemies.findIndex((e) => e.id === enemy.id);
      if (idx !== -1) this.state.enemies.splice(idx, 1);
      if (player.targetEnemyId === enemy.id) player.targetEnemyId = null;
      this.state.kills += 1;
      this.events.push({ type: 'ENEMY_DEATH', x: enemy.position.x, z: enemy.position.z });
    }
  }

  private grantPassiveStack(): void {
    const { player } = this.state;
    player.passiveStacks = Math.min(player.passiveMaxStacks, player.passiveStacks + 1);
    player.passiveTimer = player.passiveDuration;
  }

  private findEnemyAt(x: number, z: number, extraMargin: number): EnemyState | null {
    for (const enemy of this.state.enemies) {
      const dist = Math.hypot(enemy.position.x - x, enemy.position.z - z);
      if (dist <= enemy.radius + extraMargin) return enemy;
    }
    return null;
  }

  private clampToArena(x: number, z: number, entityRadius: number): Vec2 {
    const maxR = Math.max(0, this.state.arena.radius - entityRadius);
    const dist = Math.hypot(x, z);
    if (dist <= maxR || dist === 0) return new Vec2(x, z);
    const scale = maxR / dist;
    return new Vec2(x * scale, z * scale);
  }
}