import * as THREE from 'three';
import { SimEvent } from '../../core/engine/Types';

interface TimedEffect {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  growSpeed: number;
}

export class VfxManager {
  private readonly effects: TimedEffect[] = [];

  constructor(private readonly scene: THREE.Scene) {}

  public consume(events: SimEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'BLINK') {
        this.spawnRing(ev.from.x, ev.from.z, 0x0ac8b9, 0.4, 0.35, 3.2);
        this.spawnRing(ev.to.x, ev.to.z, 0x48dbfb, 0.5, 0.35, 3.8);
      } else if (ev.type === 'FLASH') {
        this.spawnRing(ev.from.x, ev.from.z, 0xffd166, 0.5, 0.35, 4.2);
        this.spawnRing(ev.to.x, ev.to.z, 0xfff3b0, 0.6, 0.35, 5.0);
      } else if (ev.type === 'W_DETONATE') {
        this.spawnRing(ev.x, ev.z, 0xffd166, 0.6, 0.4, 6.5);
      } else if (ev.type === 'HIT') {
        const color = ev.kind === 'Q' ? 0x48dbfb : ev.kind === 'E_BOLT' ? 0x0ac8b9 : 0xfff3b0;
        this.spawnRing(ev.x, ev.z, color, 0.25, 0.22, 3.0);
      } else if (ev.type === 'PLAYER_HIT') {
        this.spawnRing(ev.x, ev.z, 0xff3b30, 0.55, 0.35, 4.5);
      } else if (ev.type === 'ENEMY_DEATH') {
        this.spawnRing(ev.x, ev.z, 0xff9f43, 0.65, 0.45, 5.5);
      } else if (ev.type === 'DODGE') {
        this.spawnRing(ev.x, ev.z, 0x2ecc71, 0.5, 0.35, 3.5);
      }
    }
  }

  public update(dt: number): void {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        this.scene.remove(fx.mesh);
        fx.mesh.geometry.dispose();
        (fx.mesh.material as THREE.Material).dispose();
        this.effects.splice(i, 1);
        continue;
      }

      const progress = 1 - fx.life / fx.maxLife;
      fx.mesh.scale.setScalar(1 + progress * fx.growSpeed);
      (fx.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - progress;
    }
  }

  private spawnRing(
    x: number,
    z: number,
    color: number,
    radius: number,
    duration: number,
    growSpeed: number
  ): void {
    const geo = new THREE.RingGeometry(radius * 0.65, radius, 28);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.08, z);
    this.scene.add(mesh);
    this.effects.push({ mesh, life: duration, maxLife: duration, growSpeed });
  }
}