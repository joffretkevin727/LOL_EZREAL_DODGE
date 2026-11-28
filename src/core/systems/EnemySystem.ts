import { ENEMY_ATTACK } from '../engine/Config';
import { EnemyState, GameState, SimContext } from '../engine/Types';
import { Vec2, lerpAngle } from '../math/Vec2';

export class EnemySystem {
  public update(dt: number, state: GameState, ctx: SimContext): void {
    if (state.mode === 'SANDBOX') {
      state.telegraphs.length = 0;
      for (const enemy of state.enemies) {
        if (enemy.wMarkTimer > 0) enemy.wMarkTimer = Math.max(0, enemy.wMarkTimer - dt);
        if (enemy.hitFlashTimer > 0) enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
        if (enemy.hp < enemy.maxHp) enemy.hp = Math.min(enemy.maxHp, enemy.hp + 180 * dt);
      }
      return;
    }
    const { enemies, player, telegraphs } = state;
    telegraphs.length = 0;

    for (const enemy of enemies) {
      if (enemy.wMarkTimer > 0) enemy.wMarkTimer = Math.max(0, enemy.wMarkTimer - dt);
      if (enemy.hitFlashTimer > 0) enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
      if (enemy.attackCooldown > 0) enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);

      const distToPlayer = enemy.position.distanceTo(player.position);

      if (enemy.aiState === 'WINDUP') {
        this.updateWindup(dt, enemy, state, ctx);
        continue;
      }

      const desiredAngle = Vec2.angleBetween(enemy.position, player.position);
      enemy.facingAngle = lerpAngle(enemy.facingAngle, desiredAngle, 10 * dt);

      if (distToPlayer <= enemy.attackRange && enemy.attackCooldown <= 0) {
        enemy.aiState = 'WINDUP';
        enemy.windupTimer = enemy.windupDuration;
        enemy.aimPoint.copy(player.position);
        continue;
      }

      const desiredStopDist =
        enemy.kind === 'RANGED' ? enemy.attackRange * 0.85 : enemy.radius + player.radius + 0.4;
      if (distToPlayer > desiredStopDist) {
        const dx = (player.position.x - enemy.position.x) / distToPlayer;
        const dz = (player.position.z - enemy.position.z) / distToPlayer;
        enemy.position.x += dx * enemy.moveSpeed * dt;
        enemy.position.z += dz * enemy.moveSpeed * dt;
      }
    }

    this.resolveSeparation(enemies);
  }

  private updateWindup(dt: number, enemy: EnemyState, state: GameState, ctx: SimContext): void {
    enemy.windupTimer -= dt;
    const progress = 1 - Math.max(0, enemy.windupTimer) / enemy.windupDuration;

    if (enemy.kind === 'MELEE') {
      state.telegraphs.push({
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
      state.telegraphs.push({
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
      this.resolveAttack(enemy, state, ctx);
      enemy.aiState = 'CHASE';
    }
  }

  private resolveAttack(enemy: EnemyState, state: GameState, ctx: SimContext): void {
    const { player } = state;

    if (enemy.kind === 'MELEE') {
      enemy.attackCooldown = ENEMY_ATTACK.MELEE_CD;
      const dist = player.position.distanceTo(enemy.aimPoint);
      if (dist <= ENEMY_ATTACK.MELEE_SLAM_RADIUS + player.radius * 0.5) {
        ctx.damagePlayer(ENEMY_ATTACK.MELEE_DAMAGE);
      } else if (dist <= ENEMY_ATTACK.MELEE_SLAM_RADIUS + 2.2) {
        state.dodges += 1;
        ctx.emit({ type: 'DODGE', x: player.position.x, z: player.position.z });
      }
      return;
    }

    enemy.attackCooldown = ENEMY_ATTACK.RANGED_CD;
    const dx = enemy.aimPoint.x - enemy.position.x;
    const dz = enemy.aimPoint.z - enemy.position.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = dx / len;
    const nz = dz / len;

    state.projectiles.push({
      id: ctx.allocateId(),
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
      hitEnemyIds: [],
    });
  }

  private resolveSeparation(enemies: EnemyState[]): void {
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
}