import * as THREE from 'three';
import { GameCommand, SpellKey } from '../core/engine/Types';
import { IndicatorMode } from '../render/effects/IndicatorRenderer';

export interface InputCallbacks {
  onTogglePause: () => void;
  onCommand: (cmd: GameCommand) => void;
  onMoveClickVisual: (x: number, z: number) => void;
  onToggleCameraLock: () => void;
  onCenterCameraHold: (active: boolean) => void;
  onCameraDrag: (dx: number, dy: number) => void;
  onZoomDelta: (deltaY: number) => void;
  onIndicatorChange: (mode: IndicatorMode, aimWorld: { x: number; z: number } | null) => void;
}

const SPELL_KEY_MAP: Record<string, SpellKey> = {
  KeyQ: 'Q',
  KeyW: 'W',
  KeyE: 'E',
  KeyR: 'R',
  KeyD: 'FLASH',
  KeyF: 'FLASH',
};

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
  private activeIndicator: IndicatorMode = null;

  public readonly pointerScreen = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  public quickCastMode: 'INDICATOR' | 'INSTANT' = 'INDICATOR';

  constructor(
    private readonly domElement: HTMLElement,
    private readonly camera: THREE.Camera,
    private readonly callbacks: InputCallbacks
  ) {
    this.bindEvents();
  }

  public update(dt: number): void {
    if (this.activeIndicator) {
      const world = this.raycastGround(this.pointerScreen.x, this.pointerScreen.y);
      this.callbacks.onIndicatorChange(
        this.activeIndicator,
        world ? { x: world.x, z: world.z } : null
      );
    }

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

  private clearIndicator(): void {
    if (this.activeIndicator !== null) {
      this.activeIndicator = null;
      this.callbacks.onIndicatorChange(null, null);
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

      // Clic gauche : valide Attack-Move si le mode X est actif
      if (e.button === 0 && this.activeIndicator === 'ATTACK_MOVE') {
        const world = this.raycastGround(e.clientX, e.clientY);
        if (world) {
          this.callbacks.onCommand({ type: 'ATTACK_MOVE', target: { x: world.x, z: world.z } });
          this.callbacks.onMoveClickVisual(world.x, world.z);
        }
        this.clearIndicator();
        return;
      }

      if (e.button === 2) {
        // Clic droit annule un indicateur en cours
        this.clearIndicator();
        this.isRightMouseDown = true;
        this.holdMoveCooldown = 0.08;
        const world = this.raycastGround(e.clientX, e.clientY);
        if (world) {
          const cmdType = e.shiftKey ? 'ATTACK_MOVE' : 'RIGHT_CLICK';
          this.callbacks.onCommand({ type: cmdType, target: { x: world.x, z: world.z } });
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

      if (e.code === 'Escape') {
        this.clearIndicator();
        this.callbacks.onTogglePause();
        return;
      }
      
      const spell = SPELL_KEY_MAP[e.code];
      if (spell) {
        const world = this.raycastGround(this.pointerScreen.x, this.pointerScreen.y);
        if (this.quickCastMode === 'INSTANT') {
          if (world) {
            this.callbacks.onCommand({ type: 'CAST', spell, target: { x: world.x, z: world.z } });
          }
          return;
        }
        this.activeIndicator = spell;
        this.callbacks.onIndicatorChange(spell, world ? { x: world.x, z: world.z } : null);
        return;
      }

      if (e.code === 'KeyX') {
        this.activeIndicator = this.activeIndicator === 'ATTACK_MOVE' ? null : 'ATTACK_MOVE';
        this.callbacks.onIndicatorChange(this.activeIndicator, null);
      } else if (e.code === 'KeyS') {
        this.clearIndicator();
        this.callbacks.onCommand({ type: 'STOP' });
      } else if (e.code === 'Enter') {
        this.callbacks.onCommand({ type: 'RESTART' });
      } else if (e.code === 'KeyY') {
        this.callbacks.onToggleCameraLock();
      } else if (e.code === 'Space') {
        e.preventDefault();
        this.callbacks.onCenterCameraHold(true);
      }
    });

    window.addEventListener('keyup', (e) => {
      const spell = SPELL_KEY_MAP[e.code];
      if (spell && this.activeIndicator === spell) {
        const world = this.raycastGround(this.pointerScreen.x, this.pointerScreen.y);
        if (world) {
          this.callbacks.onCommand({ type: 'CAST', spell, target: { x: world.x, z: world.z } });
        }
        this.clearIndicator();
        return;
      }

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