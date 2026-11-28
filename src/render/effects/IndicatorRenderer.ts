import * as THREE from 'three';
import { SPELL_CONFIG } from '../../core/engine/Config';
import { SpellKey } from '../../core/engine/Types';
import { Vec2Like } from '../../core/math/Vec2';

export type IndicatorMode = SpellKey | 'ATTACK_MOVE' | null;

export class IndicatorRenderer {
  private readonly root = new THREE.Group();
  private readonly rangeRing: THREE.Mesh;
  private readonly lineMesh: THREE.Mesh;
  private readonly rangeMat: THREE.MeshBasicMaterial;
  private readonly lineMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    const ringGeo = new THREE.RingGeometry(0.96, 1.0, 64);
    ringGeo.rotateX(-Math.PI / 2);
    this.rangeMat = new THREE.MeshBasicMaterial({
      color: 0x0ac8b9,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.rangeRing = new THREE.Mesh(ringGeo, this.rangeMat);
    this.rangeRing.position.y = 0.04;
    this.root.add(this.rangeRing);

    const lineGeo = new THREE.PlaneGeometry(1, 1);
    lineGeo.rotateX(-Math.PI / 2);
    lineGeo.translate(0, 0, 0.5);
    this.lineMat = new THREE.MeshBasicMaterial({
      color: 0x48dbfb,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.lineMesh = new THREE.Mesh(lineGeo, this.lineMat);
    this.lineMesh.position.y = 0.045;
    this.root.add(this.lineMesh);

    this.root.visible = false;
    scene.add(this.root);
  }

  public sync(
    mode: IndicatorMode,
    playerPos: Vec2Like,
    aimWorld: Vec2Like | null,
    attackRange: number
  ): void {
    if (!mode) {
      this.root.visible = false;
      return;
    }

    this.root.visible = true;
    this.root.position.set(playerPos.x, 0, playerPos.z);

    if (mode === 'ATTACK_MOVE') {
      this.rangeRing.visible = true;
      this.lineMesh.visible = false;
      this.rangeRing.scale.setScalar(attackRange);
      this.rangeMat.color.setHex(0xe74c3c);
      return;
    }

    if (mode === 'E' || mode === 'FLASH') {
      const range = mode === 'E' ? SPELL_CONFIG.E.blinkRange : SPELL_CONFIG.FLASH.blinkRange;
      this.rangeRing.visible = true;
      this.lineMesh.visible = false;
      this.rangeRing.scale.setScalar(range);
      this.rangeMat.color.setHex(mode === 'FLASH' ? 0xffd166 : 0x0ac8b9);
      return;
    }

    // Skillshots linéaires : Q, W, R
    const cfg =
      mode === 'Q'
        ? { range: SPELL_CONFIG.Q.range, width: SPELL_CONFIG.Q.radius * 2, color: 0x48dbfb }
        : mode === 'W'
          ? { range: SPELL_CONFIG.W.range, width: SPELL_CONFIG.W.radius * 2, color: 0xffd166 }
          : { range: SPELL_CONFIG.R.range, width: SPELL_CONFIG.R.radius * 2, color: 0xf1c40f };

    this.rangeRing.visible = true;
    this.rangeRing.scale.setScalar(cfg.range);
    this.rangeMat.color.setHex(cfg.color);

    this.lineMesh.visible = true;
    this.lineMat.color.setHex(cfg.color);
    this.lineMesh.scale.set(cfg.width, 1, cfg.range);

    if (aimWorld) {
      const angle = Math.atan2(aimWorld.x - playerPos.x, aimWorld.z - playerPos.z);
      this.lineMesh.rotation.y = angle;
    }
  }
}