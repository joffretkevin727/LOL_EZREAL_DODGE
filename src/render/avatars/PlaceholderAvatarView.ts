import * as THREE from 'three';
import { PlayerState } from '../../core/engine/Types';
import { AvatarView } from './AvatarView';

export class PlaceholderAvatarView implements AvatarView {
  public readonly root = new THREE.Group();
  private readonly bodyGroup = new THREE.Group();
  private bobTime = 0;

  constructor(hitboxRadius: number) {
    // 1. Cercle au sol = hitbox logique exacte
    const ringGeo = new THREE.RingGeometry(hitboxRadius - 0.06, hitboxRadius, 40);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x0ac8b9,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const hitboxRing = new THREE.Mesh(ringGeo, ringMat);
    hitboxRing.position.y = 0.02;
    this.root.add(hitboxRing);

    // 2. Corps stylisé (palette Ezreal : bleu/or)
    const torsoGeo = new THREE.CapsuleGeometry(hitboxRadius * 0.55, 0.75, 8, 16);
    const torsoMat = new THREE.MeshStandardMaterial({
      color: 0x1e4e8c,
      roughness: 0.45,
      metalness: 0.25,
    });
    const torso = new THREE.Mesh(torsoGeo, torsoMat);
    torso.position.y = 0.85;
    torso.castShadow = true;
    this.bodyGroup.add(torso);

    // 3. Tête / coiffe dorée
    const headGeo = new THREE.SphereGeometry(0.28, 16, 16);
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xf1c40f,
      roughness: 0.4,
    });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 1.55;
    head.castShadow = true;
    this.bodyGroup.add(head);

    // 4. Gantelet / flèche directionnelle pointant vers +Z (facingAngle = 0)
    const pointerGeo = new THREE.ConeGeometry(0.18, 0.55, 12);
    pointerGeo.rotateX(Math.PI / 2);
    const pointerMat = new THREE.MeshStandardMaterial({
      color: 0x0ac8b9,
      emissive: 0x066b63,
      roughness: 0.2,
    });
    const pointer = new THREE.Mesh(pointerGeo, pointerMat);
    pointer.position.set(0, 0.95, hitboxRadius * 0.75);
    this.bodyGroup.add(pointer);

    this.root.add(this.bodyGroup);
  }

  public sync(state: PlayerState, dt: number): void {
    this.root.position.set(state.position.x, 0, state.position.z);
    this.root.rotation.y = state.facingAngle;

    // Légère oscillation de course pour valider la transition IDLE <-> MOVE
    if (state.animState === 'MOVE') {
      this.bobTime += dt * 12;
      this.bodyGroup.position.y = Math.abs(Math.sin(this.bobTime)) * 0.1;
    } else {
      this.bobTime = 0;
      this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, 0, dt * 12);
    }
  }

  public dispose(): void {
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }
}