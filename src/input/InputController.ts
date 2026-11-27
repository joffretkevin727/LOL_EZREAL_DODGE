import * as THREE from 'three';
import { GameCommand, SpellKey } from '../core/engine/Types';

export interface InputCallbacks {
  onCommand: (cmd: GameCommand) => void;
  onMoveClickVisual: (x: number, z: number) => void;
  onToggleCameraLock: () => void;
  onCenterCameraHold: (active: boolean) => void;
  onCameraDrag: (dx: number, dy: number) => void;
  onZoomDelta: (deltaY: number) => void;
}

export class InputController {
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly ndc = new THREE.Vector2();
  private readonly hitPoint = new THREE.Vector3();

  private isRightMouseDown = false;
  private isMiddleMouseDown = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private holdMoveCooldown = 0;

  public readonly pointerScreen = { x: window.innerWidth / 2, y: window.innerHeight / 2 };

  constructor(
    private readonly domElement: HTMLElement,
    private readonly camera: THREE.Camera,
    private readonly callbacks: InputCallbacks
  ) {
    this.bindEvents();
  }

  public update(dt: number): void {
    if (!this.isRightMouseDown) return;

    this.holdMoveCooldown -= dt;
    if (this.holdMoveCooldown <= 0) {
      const world = this.raycastGround(this.pointerScreen.x, this.pointerScreen.y);
      if (world) {
        this.callbacks.onCommand({ type: 'RIGHT_CLICK', target: { x: world.x, z: world.z } });
      }
      this.holdMoveCooldown = 0.05;
    }
  }

  private bindEvents(): void {
    this.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
    this.domElement.addEventListener('auxclick', (e) => {
      if (e.button === 1) e.preventDefault();
    });

    this.domElement.addEventListener('pointerdown', (e) => {
      this.pointerScreen.x = e.clientX;
      this.pointerScreen.y = e.clientY;

      if (e.button === 1) {
        e.preventDefault();
        this.isMiddleMouseDown = true;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        return;
      }

      if (e.button === 2) {
        this.isRightMouseDown = true;
        this.holdMoveCooldown = 0.08;
        const world = this.raycastGround(e.clientX, e.clientY);
        if (world) {
          this.callbacks.onCommand({ type: 'RIGHT_CLICK', target: { x: world.x, z: world.z } });
          this.callbacks.onMoveClickVisual(world.x, world.z);
        }
      }
    });

    window.addEventListener('pointermove', (e) => {
      this.pointerScreen.x = e.clientX;
      this.pointerScreen.y = e.clientY;

      if (this.isMiddleMouseDown) {
        const dx = e.clientX - this.lastDragX;
        const dy = e.clientY - this.lastDragY;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        this.callbacks.onCameraDrag(dx, dy);
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (e.button === 2) this.isRightMouseDown = false;
      if (e.button === 1) this.isMiddleMouseDown = false;
    });

    this.domElement.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.callbacks.onZoomDelta(e.deltaY);
      },
      { passive: false }
    );

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;

      const spellMap: Record<string, SpellKey> = {
        KeyQ: 'Q',
        KeyW: 'W',
        KeyE: 'E',
      };

      const spell = spellMap[e.code];
      if (spell) {
        const world = this.raycastGround(this.pointerScreen.x, this.pointerScreen.y);
        if (world) {
          this.callbacks.onCommand({ type: 'CAST', spell, target: { x: world.x, z: world.z } });
        }
        return;
      }

      if (e.code === 'KeyS') {
        this.callbacks.onCommand({ type: 'STOP' });
      } else if (e.code === 'KeyY') {
        this.callbacks.onToggleCameraLock();
      } else if (e.code === 'Space') {
        e.preventDefault();
        this.callbacks.onCenterCameraHold(true);
      } else if (e.code === 'KeyR') {
        this.callbacks.onCommand({ type: 'RESTART' });
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        this.callbacks.onCenterCameraHold(false);
      }
    });
  }

  private raycastGround(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.domElement.getBoundingClientRect();
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.ndc, this.camera);
    return this.raycaster.ray.intersectPlane(this.groundPlane, this.hitPoint);
  }
}