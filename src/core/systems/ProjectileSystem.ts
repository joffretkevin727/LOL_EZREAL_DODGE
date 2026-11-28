import { SPELL_CONFIG } from '../engine/Config';
import { EnemyState, GameState, ProjectileState, SimContext } from '../engine/Types';

export class ProjectileSystem {
  public update(dt: number, state: GameState, ctx: SimContext): void {
    const { projectiles, enemies, player } = state;

    for (let i = projectiles.length - 1; i >= 0; i--) {
      const proj = projectiles[i];

      if (proj.owner === 'ENEMY') {
        const step = proj.speed * dt;
        proj.position.x += proj.direction.x * step;
        proj.position.z += proj.direction.z * step;
        proj.rangeRemaining -= step;

        const distToPlayer = proj.position.distanceTo(player.position);
        if (distToPlayer <= proj.radius + player.radius * 0.85) {
          ctx.damagePlayer(proj.damage);
          projectiles.splice(i, 1);
          continue;
        }

        if (distToPlayer <= proj.radius + player.radius + 1.55) {
          proj.nearMissed = true;
        }

        if (proj.rangeRemaining <= 0) {
          if (proj.nearMissed) {
            state.dodges += 1;
            ctx.emit({ type: 'DODGE', x: player.position.x, z: player.position.z });
          }
          projectiles.splice(i, 1);
        }
        continue;
      }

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
          this.resolvePlayerHit(proj, target, state, ctx);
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
        let consumed = false;
        for (const enemy of enemies) {
          if (proj.hitEnemyIds.includes(enemy.id)) continue;
          if (proj.position.distanceTo(enemy.position) <= proj.radius + enemy.radius) {
            proj.hitEnemyIds.push(enemy.id);
            this.resolvePlayerHit(proj, enemy, state, ctx);
            if (proj.kind !== 'R') {
              consumed = true;
              break;
            }
          }
        }

        if (consumed || proj.rangeRemaining <= 0) {
          projectiles.splice(i, 1);
        }

        if (hitEnemy) {
          this.resolvePlayerHit(proj, hitEnemy, state, ctx);
          projectiles.splice(i, 1);
          continue;
        }

        if (proj.rangeRemaining <= 0) {
          projectiles.splice(i, 1);
        }
      }
    }
  }

  private resolvePlayerHit(
    proj: ProjectileState,
    enemy: EnemyState,
    state: GameState,
    ctx: SimContext
  ): void {
    const { player } = state;

    if (proj.kind === 'W') {
      enemy.wMarkTimer = SPELL_CONFIG.W.markDuration;
      ctx.grantPassiveStack();
      ctx.emit({ type: 'W_MARK', x: enemy.position.x, z: enemy.position.z });
      return;
    }

    const baseDamage =
      proj.kind === 'R'
        ? Math.round(proj.damage * Math.max(0.5, 1 - (proj.hitEnemyIds.length - 1) * 0.1))
        : proj.damage;
    let totalDamage = baseDamage;
    let detonated = false;

    if (enemy.wMarkTimer > 0) {
      enemy.wMarkTimer = 0;
      detonated = true;
      totalDamage += SPELL_CONFIG.W.bonusDamage;
      player.mana = Math.min(player.maxMana, player.mana + SPELL_CONFIG.W.manaRefund);
      ctx.grantPassiveStack();
      ctx.emit({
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
      player.cooldowns.R = Math.max(0, player.cooldowns.R - SPELL_CONFIG.Q.cdrOnHit);
      ctx.grantPassiveStack();
    } else if (proj.kind === 'E_BOLT' || proj.kind === 'R') {
      ctx.grantPassiveStack();
    }

    enemy.hp -= totalDamage;
    enemy.hitFlashTimer = 0.14;

    ctx.emit({
      type: 'HIT',
      x: enemy.position.x,
      z: enemy.position.z,
      damage: totalDamage,
      kind: proj.kind,
      isWDetonation: detonated,
    });

    if (enemy.hp <= 0) {
      ctx.grantXp(enemy.kind === 'MELEE' ? 70 : 55);
      const idx = state.enemies.findIndex((e) => e.id === enemy.id);
      if (idx !== -1) state.enemies.splice(idx, 1);
      if (player.targetEnemyId === enemy.id) player.targetEnemyId = null;
      state.kills += 1;
      ctx.emit({ type: 'ENEMY_DEATH', x: enemy.position.x, z: enemy.position.z });
    }
  }
}