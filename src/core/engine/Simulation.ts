import { Vec2, lerpAngle } from '../math/Vec2';
import {
  EnemyState,
  GameCommand,
  GameState,
  ProjectileKind,
  ProjectileState,
  SimEvent,
  SpellKey,
} from './Types';

const STOP_EPSILON = 0.05;

const SPELL_CONFIG = {
  Q: { cd: 4.5, castTime: 0.2, range: 11.5, speed: 22, radius: 0.45, damage: 95, cdrOnHit: 1.5 },
  W: { cd: 8.0, castTime: 0.2, range: 11.5, speed: 17, radius: 0.65, markDuration: 4.0, bonusDamage: 120 },
  E: { cd: 14.0, castTime: 0.18, blinkRange: 4.75, boltRange: 7.5, boltSpeed: 24, boltRadius: 0.35, damage: 85 },
  AA: { speed: 20, radius: 0.25, damage: 65 },
} as const;

export class Simulation {
  public readonly state: GameState;
  private commandQueue: GameCommand[] = [];
  private events: SimEvent[] = [];
  private nextEntityId = 1;

  constructor() {
    this.state = {
      tick: 0,
      elapsedTime: 0,
      arena: { radius: 18 },
      player: {
        position: new Vec2(0, 4),
        targetPosition: null,
        targetEnemyId: null,
        facingAngle: Math.PI,
        radius: 0.65,
        moveSpeed: 5.2,
        turnSpeed: 18,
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
    };

    this.spawnTrainingDummies();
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
    this.updateTimers(dt);
    this.processCommands();
    this.updatePendingCast(dt);
    this.updatePlayerMovementAndAutoAttack(dt);
    this.updateProjectiles(dt);
    this.updateEnemies(dt);

    this.state.tick += 1;
    this.state.elapsedTime += dt;
  }

  private spawnTrainingDummies(): void {
    const positions = [
      { x: 0, z: -4 },
      { x: -5.5, z: -2.5 },
      { x: 5.5, z: -2.5 },
    ];

    for (const p of positions) {
      this.state.enemies.push({
        id: this.nextEntityId++,
        position: new Vec2(p.x, p.z),
        radius: 0.75,
        hp: 1000,
        maxHp: 1000,
        wMarkTimer: 0,
        hitFlashTimer: 0,
        outOfCombatTimer: 0,
        isDummy: true,
      });
    }
  }

  private updateTimers(dt: number): void {
    const { player } = this.state;

    player.attackCooldown = Math.max(0, player.attackCooldown - dt);
    player.cooldowns.Q = Math.max(0, player.cooldowns.Q - dt);
    player.cooldowns.W = Math.max(0, player.cooldowns.W - dt);
    player.cooldowns.E = Math.max(0, player.cooldowns.E - dt);

    if (player.passiveTimer > 0) {
      player.passiveTimer = Math.max(0, player.passiveTimer - dt);
      if (player.passiveTimer === 0) {
        player.passiveStacks = 0;
      }
    }

    if (player.animTimer > 0) {
      player.animTimer = Math.max(0, player.animTimer - dt);
    }
  }

  private processCommands(): void {
    const { player } = this.state;

    for (const cmd of this.commandQueue) {
      if (cmd.type === 'STOP') {
        player.targetPosition = null;
        player.targetEnemyId = null;
        if (!player.pendingCast) {
          player.animState = 'IDLE';
        }
      } else if (cmd.type === 'RIGHT_CLICK') {
        const clickedEnemy = this.findEnemyAt(cmd.target.x, cmd.target.z, 0.45);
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
      this.fireSkillshot('Q', target, SPELL_CONFIG.Q.speed, SPELL_CONFIG.Q.range, SPELL_CONFIG.Q.radius, SPELL_CONFIG.Q.damage);
    } else if (spell === 'W') {
      this.fireSkillshot('W', target, SPELL_CONFIG.W.speed, SPELL_CONFIG.W.range, SPELL_CONFIG.W.radius, 0);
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

    // Priorité absolue à un ennemi marqué par W à portée, sinon le plus proche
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

    // 1. Si une cible ennemie est verrouillée au clic droit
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

        // Trop loin : on avance vers la cible
        this.movePlayerTowards(enemy.position, dt);
        return;
      }
    }

    // 2. Sinon, déplacement libre vers targetPosition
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
    if (player.animTimer <= 0) {
      player.animState = 'MOVE';
    }
  }

  private fireSkillshot(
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
      kind,
      position: new Vec2(player.position.x + dx * 0.5, player.position.z + dz * 0.5),
      direction: new Vec2(dx, dz),
      speed,
      radius,
      rangeRemaining: range,
      damage,
      targetEnemyId: null,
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
      kind,
      position: new Vec2(player.position.x, player.position.z),
      direction: new Vec2(dx / len, dz / len),
      speed,
      radius,
      rangeRemaining: 30,
      damage,
      targetEnemyId: target.id,
    });
  }

  private updateProjectiles(dt: number): void {
    const { projectiles, enemies } = this.state;

    for (let i = projectiles.length - 1; i >= 0; i--) {
      const proj = projectiles[i];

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
          this.resolveProjectileHit(proj, target);
          projectiles.splice(i, 1);
          continue;
        }

        proj.direction.set(dx / dist, dz / dist);
        proj.position.x += proj.direction.x * step;
        proj.position.z += proj.direction.z * step;
      } else {
        const step = proj.speed * dt;
        proj.position.x += proj.direction.x * step;
        proj.position.z += proj.direction.z * step;
        proj.rangeRemaining -= step;

        let hitEnemy: EnemyState | null = null;
        for (const enemy of enemies) {
          const dist = proj.position.distanceTo(enemy.position);
          if (dist <= proj.radius + enemy.radius) {
            hitEnemy = enemy;
            break;
          }
        }

        if (hitEnemy) {
          this.resolveProjectileHit(proj, hitEnemy);
          projectiles.splice(i, 1);
          continue;
        }

        if (proj.rangeRemaining <= 0) {
          projectiles.splice(i, 1);
        }
      }
    }
  }

  private resolveProjectileHit(proj: ProjectileState, enemy: EnemyState): void {
    const { player } = this.state;

    if (proj.kind === 'W') {
      enemy.wMarkTimer = SPELL_CONFIG.W.markDuration;
      enemy.outOfCombatTimer = 0;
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
      // Réduit tous les temps de recharge actifs de 1.5s
      player.cooldowns.Q = Math.max(0, player.cooldowns.Q - SPELL_CONFIG.Q.cdrOnHit);
      player.cooldowns.W = Math.max(0, player.cooldowns.W - SPELL_CONFIG.Q.cdrOnHit);
      player.cooldowns.E = Math.max(0, player.cooldowns.E - SPELL_CONFIG.Q.cdrOnHit);
      this.grantPassiveStack();
    } else if (proj.kind === 'E_BOLT') {
      this.grantPassiveStack();
    }

    enemy.hp = Math.max(enemy.isDummy ? 1 : 0, enemy.hp - totalDamage);
    enemy.hitFlashTimer = 0.14;
    enemy.outOfCombatTimer = 0;

    this.events.push({
      type: 'HIT',
      x: enemy.position.x,
      z: enemy.position.z,
      damage: totalDamage,
      kind: proj.kind,
      isWDetonation: detonated,
    });
  }

  private grantPassiveStack(): void {
    const { player } = this.state;
    player.passiveStacks = Math.min(player.passiveMaxStacks, player.passiveStacks + 1);
    player.passiveTimer = player.passiveDuration;
  }

  private updateEnemies(dt: number): void {
    for (const enemy of this.state.enemies) {
      if (enemy.wMarkTimer > 0) enemy.wMarkTimer = Math.max(0, enemy.wMarkTimer - dt);
      if (enemy.hitFlashTimer > 0) enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);

      if (enemy.isDummy) {
        enemy.outOfCombatTimer += dt;
        if (enemy.outOfCombatTimer >= 3.0 && enemy.hp < enemy.maxHp) {
          enemy.hp = Math.min(enemy.maxHp, enemy.hp + 350 * dt);
        }
      }
    }
  }

  private findEnemyAt(x: number, z: number, extraMargin: number): EnemyState | null {
    for (const enemy of this.state.enemies) {
      const dist = Math.hypot(enemy.position.x - x, enemy.position.z - z);
      if (dist <= enemy.radius + extraMargin) {
        return enemy;
      }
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