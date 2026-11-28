import * as THREE from 'three';
import { EnemyState, ProjectileState } from '../../core/engine/Types';

interface EnemyVisual {
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  wMarkRing: THREE.Mesh;
  hpBarGroup: THREE.Group;
  hpFill: THREE.Mesh;
}

export class EntityRenderer {
  private readonly enemyMap = new Map<number, EnemyVisual>();
  private readonly projMap = new Map<number, THREE.Mesh>();

  constructor(private readonly scene: THREE.Scene) {}

  public sync(
    enemies: EnemyState[],
    projectiles: ProjectileState[],
    dt: number,
    camera: THREE.Camera
  ): void {
    this.syncEnemies(enemies, dt, camera);
    this.syncProjectiles(projectiles);
  }

  private syncEnemies(enemies: EnemyState[], dt: number, camera: THREE.Camera): void {
    const activeIds = new Set<number>();

    for (const enemy of enemies) {
      activeIds.add(enemy.id);
      let vis = this.enemyMap.get(enemy.id);
      if (!vis) {
        vis = this.createEnemyVisual(enemy);
        this.enemyMap.set(enemy.id, vis);
        this.scene.add(vis.group);
      }

      vis.group.position.set(enemy.position.x, 0, enemy.position.z);
      vis.group.rotation.y = enemy.facingAngle;
      vis.hpBarGroup.quaternion
        .copy(vis.group.quaternion)
        .invert()
        .multiply(camera.quaternion);

      // Flash d'impact
      if (enemy.hitFlashTimer > 0) {
        vis.bodyMat.emissive.setHex(0xffffff);
        vis.bodyMat.emissiveIntensity = 0.65;
      } else {
        vis.bodyMat.emissive.setHex(0x000000);
        vis.bodyMat.emissiveIntensity = 0;
      }

      // Anneau doré de la marque W
      vis.wMarkRing.visible = enemy.wMarkTimer > 0;
      if (vis.wMarkRing.visible) {
        vis.wMarkRing.rotation.z += dt * 3.5;
        const pulse = 1 + Math.sin(performance.now() * 0.01) * 0.08;
        vis.wMarkRing.scale.setScalar(pulse);
      }

      // Barre de PV
      const ratio = Math.max(0.001, enemy.hp / enemy.maxHp);
      vis.hpFill.scale.x = ratio;
      vis.hpFill.position.x = -(1 - ratio) * 0.7;
    }

    for (const [id, vis] of this.enemyMap) {
      if (!activeIds.has(id)) {
        this.scene.remove(vis.group);
        this.enemyMap.delete(id);
      }
    }
  }

  private createEnemyVisual(enemy: EnemyState): EnemyVisual {
    const group = new THREE.Group();

    // Hitbox au sol
    const ringGeo = new THREE.RingGeometry(enemy.radius - 0.06, enemy.radius, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xe74c3c, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.02;
    group.add(ring);

    const isMelee = enemy.kind === 'MELEE';
    const bodyGeo = isMelee
      ? new THREE.CylinderGeometry(0.52, 0.62, 1.5, 12)
      : new THREE.CylinderGeometry(0.36, 0.48, 1.75, 14);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: isMelee ? 0xc0392b : 0x7d3c98,
      roughness: 0.45,
      metalness: 0.3,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = isMelee ? 0.75 : 0.88;
    body.castShadow = true;
    group.add(body);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.16, 0.25),
      new THREE.MeshBasicMaterial({ color: isMelee ? 0xff9f43 : 0xff4d4f })
    );
    visor.position.set(0, isMelee ? 1.25 : 1.48, 0.36);
    group.add(visor);

    // Marque Z/W (anneau doré orbital)
    const wGeo = new THREE.TorusGeometry(enemy.radius + 0.25, 0.07, 10, 32);
    wGeo.rotateX(Math.PI / 2);
    const wMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
    const wMarkRing = new THREE.Mesh(wGeo, wMat);
    wMarkRing.position.y = 1.05;
    wMarkRing.visible = false;
    group.add(wMarkRing);

    // Barre de PV 3D (fond + remplissage)
    const hpBarGroup = new THREE.Group();
    hpBarGroup.position.set(0, 2.45, 0);

    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.44, 0.18),
      new THREE.MeshBasicMaterial({ color: 0x091428, side: THREE.DoubleSide })
    );
    hpBarGroup.add(hpBg);

    const hpFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 0.13),
      new THREE.MeshBasicMaterial({ color: 0xe74c3c, side: THREE.DoubleSide })
    );
    hpFill.position.z = 0.01;
    hpBarGroup.add(hpFill);

    group.add(hpBarGroup);

    return { group, bodyMat, wMarkRing, hpFill, hpBarGroup };
  }

  private syncProjectiles(projectiles: ProjectileState[]): void {
    const activeIds = new Set<number>();

    for (const proj of projectiles) {
      activeIds.add(proj.id);
      let mesh = this.projMap.get(proj.id);
      if (!mesh) {
        mesh = this.createProjectileMesh(proj);
        this.projMap.set(proj.id, mesh);
        this.scene.add(mesh);
      }

      mesh.position.set(proj.position.x, 0.95, proj.position.z);
      mesh.rotation.y = Math.atan2(proj.direction.x, proj.direction.z);
      if (proj.kind === 'W') {
        mesh.rotation.z += 0.18;
      } else if (proj.kind === 'E_BOLT') {
        mesh.rotation.x += 0.25;
      }
    }

    for (const [id, mesh] of this.projMap) {
      if (!activeIds.has(id)) {
        this.scene.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        this.projMap.delete(id);
      }
    }
  }

  private createProjectileMesh(proj: ProjectileState): THREE.Mesh {
    if (proj.kind === 'ENEMY_BOLT') {
      const geo = new THREE.SphereGeometry(proj.radius, 12, 12);
      const mat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
      return new THREE.Mesh(geo, mat);
    }
    if (proj.kind === 'Q') {
      const geo = new THREE.ConeGeometry(0.24, 1.35, 10);
      geo.rotateX(Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: 0x48dbfb });
      return new THREE.Mesh(geo, mat);
    }
    if (proj.kind === 'W') {
      const geo = new THREE.TorusGeometry(0.45, 0.12, 10, 24);
      geo.rotateX(Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
      return new THREE.Mesh(geo, mat);
    }
    if (proj.kind === 'E_BOLT') {
      const geo = new THREE.OctahedronGeometry(0.28, 0);
      const mat = new THREE.MeshBasicMaterial({ color: 0x0ac8b9 });
      return new THREE.Mesh(geo, mat);
    }
    if (proj.kind === 'R') {
      const geo = new THREE.TorusGeometry(1.45, 0.22, 10, 28, Math.PI);
      geo.rotateX(Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
      return new THREE.Mesh(geo, mat);
    }
    // AA
    const geo = new THREE.CapsuleGeometry(0.1, 0.45, 4, 8);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
    return new THREE.Mesh(geo, mat);
  }
}