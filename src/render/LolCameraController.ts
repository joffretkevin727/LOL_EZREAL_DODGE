import * as THREE from 'three';
import { Vec2Like } from '../core/math/Vec2';

export class LolCameraController {
  public readonly camera: THREE.PerspectiveCamera;
  public isLocked = true;
  private isCenterHeld = false;

  private readonly focusPoint = new THREE.Vector3(0, 0, 4);
  private distance = 22;
  private readonly minDistance = 12;
  private readonly maxDistance = 32;

  private readonly pitchRad = THREE.MathUtils.degToRad(56);
  private readonly edgeScrollMargin = 24;
  private readonly edgeScrollSpeed = 24;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.5, 150);
    this.applyCameraTransform();
  }

  public resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  public toggleLock(): void {
    this.isLocked = !this.isLocked;
  }

  public setCenterHeld(active: boolean): void {
    this.isCenterHeld = active;
  }

  public addZoom(deltaY: number): void {
    const step = Math.sign(deltaY) * 1.8;
    this.distance = THREE.MathUtils.clamp(this.distance + step, this.minDistance, this.maxDistance);
  }

  public panByScreenDelta(dx: number, dy: number, arenaRadius: number): void {
    // Le drag molette passe automatiquement en caméra libre pour un contrôle immédiat
    this.isLocked = false;
    const scale = this.distance * 0.00145;
    this.focusPoint.x -= dx * scale;
    this.focusPoint.z -= dy * scale * 1.25;

    const maxPan = arenaRadius + 4;
    this.focusPoint.x = THREE.MathUtils.clamp(this.focusPoint.x, -maxPan, maxPan);
    this.focusPoint.z = THREE.MathUtils.clamp(this.focusPoint.z, -maxPan, maxPan);
  }

  public update(
    dt: number,
    playerPos: Vec2Like,
    pointerScreen: { x: number; y: number },
    arenaRadius: number
  ): void {
    if (this.isLocked || this.isCenterHeld) {
      const followRate = Math.min(1, dt * 14);
      this.focusPoint.x = THREE.MathUtils.lerp(this.focusPoint.x, playerPos.x, followRate);
      this.focusPoint.z = THREE.MathUtils.lerp(this.focusPoint.z, playerPos.z, followRate);
    } else {
      const w = window.innerWidth;
      const h = window.innerHeight;
      let moveX = 0;
      let moveZ = 0;

      if (pointerScreen.x < this.edgeScrollMargin) moveX -= 1;
      if (pointerScreen.x > w - this.edgeScrollMargin) moveX += 1;
      if (pointerScreen.y < this.edgeScrollMargin) moveZ -= 1;
      if (pointerScreen.y > h - this.edgeScrollMargin) moveZ += 1;

      if (moveX !== 0 || moveZ !== 0) {
        const len = Math.hypot(moveX, moveZ);
        this.focusPoint.x += (moveX / len) * this.edgeScrollSpeed * dt;
        this.focusPoint.z += (moveZ / len) * this.edgeScrollSpeed * dt;

        const maxPan = arenaRadius + 4;
        this.focusPoint.x = THREE.MathUtils.clamp(this.focusPoint.x, -maxPan, maxPan);
        this.focusPoint.z = THREE.MathUtils.clamp(this.focusPoint.z, -maxPan, maxPan);
      }
    }

    this.applyCameraTransform();
  }

  private applyCameraTransform(): void {
    const offsetY = Math.sin(this.pitchRad) * this.distance;
    const offsetZ = Math.cos(this.pitchRad) * this.distance;

    this.camera.position.set(
      this.focusPoint.x,
      this.focusPoint.y + offsetY,
      this.focusPoint.z + offsetZ
    );
    this.camera.lookAt(this.focusPoint);
  }
}