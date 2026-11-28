import { SPELL_CONFIG, STOP_EPSILON } from '../engine/Config';
import { EnemyState, GameCommand, GameState, SimContext, SpellKey } from '../engine/Types';
import { Vec2, lerpAngle } from '../math/Vec2';
import { getCooldownMultiplier } from '../engine/Leveling';

export class PlayerSystem {
  public getEffectiveAttackSpeed(state: GameState): number {
    const { player } = state;
    return player.baseAttackSpeed * (1 + player.passiveStacks * 0.1);
  }

  public updateTimers(dt: number, state: GameState): void {
    const { player } = state;

    player.attackCooldown = Math.max(0, player.attackCooldown - dt);
    player.cooldowns.Q = Math.max(0, player.cooldowns.Q - dt);
    player.cooldowns.W = Math.max(0, player.cooldowns.W - dt);
    player.cooldowns.E = Math.max(0, player.cooldowns.E - dt);
    player.cooldowns.R = Math.max(0, player.cooldowns.R - dt);
    player.cooldowns.FLASH = Math.max(0, player.cooldowns.FLASH - dt);
    player.hitFlashTimer = Math.max(0, player.hitFlashTimer - dt);

    if (player.mana < player.maxMana) {
      player.mana = Math.min(player.maxMana, player.mana + player.manaRegen * dt);
    }

    if (player.passiveTimer > 0) {
      player.passiveTimer = Math.max(0, player.passiveTimer - dt);
      if (player.passiveTimer === 0) player.passiveStacks = 0;
    }

    if (player.animTimer > 0) {
      player.animTimer = Math.max(0, player.animTimer - dt);
    }
  }

  public applyCommand(cmd: GameCommand, state: GameState, ctx: SimContext): void {
    const { player } = state;

    if (cmd.type === 'STOP') {
      player.targetPosition = null;
      player.targetEnemyId = null;
      player.attackMoveTarget = null;
      if (!player.pendingCast) player.animState = 'IDLE';
    } else if (cmd.type === 'RIGHT_CLICK') {
      player.attackMoveTarget = null;
      const clickedEnemy = this.findEnemyAt(state, cmd.target.x, cmd.target.z, 0.5);
      if (clickedEnemy) {
        player.targetEnemyId = clickedEnemy.id;
        player.targetPosition = null;
      } else {
        player.targetEnemyId = null;
        player.targetPosition = ctx.clampToArena(cmd.target.x, cmd.target.z, player.radius);
      }
    } else if (cmd.type === 'ATTACK_MOVE') {
      player.targetEnemyId = null;
      player.targetPosition = null;
      player.attackMoveTarget = ctx.clampToArena(cmd.target.x, cmd.target.z, player.radius);
    } else if (cmd.type === 'CAST') {
      this.tryStartCast(cmd.spell, cmd.target, state, ctx);
    }
  }

  public updatePendingCast(dt: number, state: GameState, ctx: SimContext): void {
    const { player } = state;
    if (!player.pendingCast) return;

    player.pendingCast.remainingTime -= dt;
    if (player.pendingCast.remainingTime > 0) return;

    const { spell, target } = player.pendingCast;
    player.pendingCast = null;
    const cost = SPELL_CONFIG[spell].manaCost;
    if (player.mana < cost) return;
    player.mana -= cost;

    const cdMult = spell === 'FLASH' ? 1 : getCooldownMultiplier(player.abilityHaste);
    player.cooldowns[spell] = player.maxCooldowns[spell] * cdMult;

    if (spell === 'Q') {
      this.fireSkillshot(state, ctx, 'Q', target, SPELL_CONFIG.Q.speed, SPELL_CONFIG.Q.range, SPELL_CONFIG.Q.radius, SPELL_CONFIG.Q.damage);
    } else if (spell === 'W') {
      this.fireSkillshot(state, ctx, 'W', target, SPELL_CONFIG.W.speed, SPELL_CONFIG.W.range, SPELL_CONFIG.W.radius, 0);
    } else if (spell === 'E') {
      this.executeArcaneShift(target, state, ctx);
    } else if (spell === 'R') {
      this.fireSkillshot(state, ctx, 'R', target, SPELL_CONFIG.R.speed, SPELL_CONFIG.R.range, SPELL_CONFIG.R.radius, SPELL_CONFIG.R.damage);
    }
  }

  public updateMovementAndAutoAttack(dt: number, state: GameState, ctx: SimContext): void {
    const { player } = state;
    if (player.pendingCast) return;

    if (player.targetEnemyId !== null) {
      const enemy = state.enemies.find((e) => e.id === player.targetEnemyId);
      if (!enemy) {
        player.targetEnemyId = null;
      } else {
        const dist = player.position.distanceTo(enemy.position);
        const effectiveRange = player.attackRange + enemy.radius;

        if (dist <= effectiveRange) {
          const desiredAngle = Vec2.angleBetween(player.position, enemy.position);
          player.facingAngle = lerpAngle(player.facingAngle, desiredAngle, player.turnSpeed * dt);

          if (player.attackCooldown <= 0) {
            player.attackCooldown = 1 / this.getEffectiveAttackSpeed(state);
            player.animState = 'ATTACK';
            player.animTimer = 0.22;
            this.spawnHomingProjectile(state, ctx, 'AA', enemy, SPELL_CONFIG.AA.speed, SPELL_CONFIG.AA.radius, player.ad);
          } else if (player.animTimer <= 0) {
            player.animState = 'IDLE';
          }
          return;
        }

        this.moveTowards(state, enemy.position, dt);
        return;
      }
    }

    if (player.attackMoveTarget) {
      const nearestInRange = this.findNearestEnemyInRange(state, player.attackRange);
      if (nearestInRange) {
        const desiredAngle = Vec2.angleBetween(player.position, nearestInRange.position);
        player.facingAngle = lerpAngle(player.facingAngle, desiredAngle, player.turnSpeed * dt);
        if (player.attackCooldown <= 0) {
          player.attackCooldown = 1 / this.getEffectiveAttackSpeed(state);
          player.animState = 'ATTACK';
          player.animTimer = 0.22;
          this.spawnHomingProjectile(state, ctx, 'AA', nearestInRange, SPELL_CONFIG.AA.speed, SPELL_CONFIG.AA.radius, player.ad);
        } else if (player.animTimer <= 0) {
          player.animState = 'IDLE';
        }
        return;
      }

      const distAM = player.position.distanceTo(player.attackMoveTarget);
      if (distAM <= STOP_EPSILON) {
        player.position.copy(player.attackMoveTarget);
        player.attackMoveTarget = null;
        if (player.animTimer <= 0) player.animState = 'IDLE';
        return;
      }
      this.moveTowards(state, player.attackMoveTarget, dt);
      return;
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

    this.moveTowards(state, player.targetPosition, dt);
  }

  private tryStartCast(
    spell: SpellKey,
    target: { x: number; z: number },
    state: GameState,
    ctx: SimContext
  ): void {
    const { player } = state;
    if (player.cooldowns[spell] > 0) return;
    if (player.mana < SPELL_CONFIG[spell].manaCost) return;

    // Flash est instantané et peut être utilisé même pendant une incantation
    if (spell === 'FLASH') {
      this.executeFlash(target, state, ctx);
      return;
    }

    if (player.pendingCast) return;

    const castTime = SPELL_CONFIG[spell].castTime;
    player.facingAngle = Vec2.angleBetween(player.position, target);
    player.targetPosition = null;
    player.attackMoveTarget = null;
    player.pendingCast = {
      spell,
      target: new Vec2(target.x, target.z),
      remainingTime: castTime,
    };
    player.animState =
      spell === 'Q' ? 'CAST_Q' : spell === 'W' ? 'CAST_W' : spell === 'E' ? 'CAST_E' : 'CAST_R';
    player.animTimer = castTime + 0.14;
  }

  private executeFlash(target: { x: number; z: number }, state: GameState, ctx: SimContext): void {
    const { player } = state;
    const from = { x: player.position.x, z: player.position.z };
    const dx = target.x - player.position.x;
    const dz = target.z - player.position.z;
    const dist = Math.hypot(dx, dz);
    const maxBlink = SPELL_CONFIG.FLASH.blinkRange;

    let destX = target.x;
    let destZ = target.z;
    if (dist > maxBlink && dist > 0) {
      const scale = maxBlink / dist;
      destX = player.position.x + dx * scale;
      destZ = player.position.z + dz * scale;
    }

    const clamped = ctx.clampToArena(destX, destZ, player.radius);
    player.position.copy(clamped);
    player.cooldowns.FLASH = player.maxCooldowns.FLASH;
    ctx.emit({ type: 'FLASH', from, to: { x: clamped.x, z: clamped.z } });
  }

  private findNearestEnemyInRange(state: GameState, range: number): EnemyState | null {
    const { player, enemies } = state;
    let best: EnemyState | null = null;
    let bestDist = Infinity;
    for (const enemy of enemies) {
      const d = player.position.distanceTo(enemy.position);
      if (d <= range + enemy.radius && d < bestDist) {
        best = enemy;
        bestDist = d;
      }
    }
    return best;
  }

  private executeArcaneShift(cursorTarget: Vec2, state: GameState, ctx: SimContext): void {
    const { player } = state;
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

    const clamped = ctx.clampToArena(destX, destZ, player.radius);
    player.position.copy(clamped);
    ctx.emit({ type: 'BLINK', from, to: { x: clamped.x, z: clamped.z } });

    const targetEnemy = this.findArcaneShiftTarget(state, SPELL_CONFIG.E.boltRange);
    if (targetEnemy) {
      player.facingAngle = Vec2.angleBetween(player.position, targetEnemy.position);
      this.spawnHomingProjectile(state, ctx, 'E_BOLT', targetEnemy, SPELL_CONFIG.E.boltSpeed, SPELL_CONFIG.E.boltRadius, SPELL_CONFIG.E.damage);
    }
  }

  private findArcaneShiftTarget(state: GameState, range: number): EnemyState | null {
    const { player, enemies } = state;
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

  private moveTowards(state: GameState, target: Vec2, dt: number): void {
    const { player } = state;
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

  private fireSkillshot(
    state: GameState,
    ctx: SimContext,
    kind: 'Q' | 'W' | 'R',
    target: Vec2,
    speed: number,
    range: number,
    radius: number,
    damage: number
  ): void {
    const { player } = state;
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

    state.projectiles.push({
      id: ctx.allocateId(),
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
      hitEnemyIds: [],
    });
  }

  private spawnHomingProjectile(
    state: GameState,
    ctx: SimContext,
    kind: 'AA' | 'E_BOLT',
    target: EnemyState,
    speed: number,
    radius: number,
    damage: number
  ): void {
    const { player } = state;
    const dx = target.position.x - player.position.x;
    const dz = target.position.z - player.position.z;
    const len = Math.hypot(dx, dz) || 1;

    state.projectiles.push({
      id: ctx.allocateId(),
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
      hitEnemyIds: [],
    });
  }

  private findEnemyAt(state: GameState, x: number, z: number, extraMargin: number): EnemyState | null {
    for (const enemy of state.enemies) {
      const dist = Math.hypot(enemy.position.x - x, enemy.position.z - z);
      if (dist <= enemy.radius + extraMargin) return enemy;
    }
    return null;
  }
}