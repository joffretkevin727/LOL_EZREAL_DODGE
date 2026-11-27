import * as THREE from 'three';

export class ClickIndicator {
  public readonly mesh: THREE.Mesh;
  private readonly material: THREE.MeshBasicMaterial;
  private life = 0;
  private readonly duration = 0.35;

  constructor() {
    const geo = new THREE.RingGeometry(0.28, 0.4, 24);
    geo.rotateX(-Math.PI / 2);
    this.material = new THREE.MeshBasicMaterial({
      color: 0x2ecc71,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.position.y = 0.03;
    this.mesh.visible = false;
  }

  public trigger(x: number, z: number): void {
    this.mesh.position.set(x, 0.03, z);
    this.life = this.duration;
    this.mesh.visible = true;
    this.mesh.scale.setScalar(1.3);
    this.material.opacity = 0.95;
  }

  public update(dt: number): void {
    if (this.life <= 0) return;

    this.life -= dt;
    if (this.life <= 0) {
      this.mesh.visible = false;
      return;
    }

    const progress = 1 - this.life / this.duration;
    const scale = THREE.MathUtils.lerp(1.25, 0.25, progress);
    this.mesh.scale.setScalar(scale);
    this.material.opacity = 1 - progress;
  }
}