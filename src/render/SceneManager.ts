import * as THREE from 'three';
import { GameState, SimEvent } from '../core/engine/Types';
import { AvatarView } from './avatars/AvatarView';
import { GltfEzrealView } from './avatars/GltfEzrealView';
import { ClickIndicator } from './effects/ClickIndicator';
import { VfxManager } from './effects/VfxManager';
import { EntityRenderer } from './entities/EntityRenderer';
import { LolCameraController } from './LolCameraController';
import { TelegraphRenderer } from './effects/TelegraphRenderer';
import { IndicatorMode, IndicatorRenderer } from './effects/IndicatorRenderer';

export class SceneManager {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly cameraController: LolCameraController;

  private readonly playerAvatar: AvatarView;
  private readonly clickIndicator: ClickIndicator;
  private readonly entityRenderer: EntityRenderer;
  private readonly vfxManager: VfxManager;
  private readonly telegraphRenderer: TelegraphRenderer;

  private readonly indicatorRenderer: IndicatorRenderer;
  private indicatorMode: IndicatorMode = null;
  private indicatorAim: { x: number; z: number } | null = null;

  constructor(container: HTMLElement, initialState: GameState) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x091428);
    this.scene.fog = new THREE.Fog(0x091428, 36, 75);

    this.cameraController = new LolCameraController(window.innerWidth / window.innerHeight);

    this.setupLighting();
    this.buildArena(initialState.arena.radius);

    this.playerAvatar = new GltfEzrealView(initialState.player.radius);
    this.scene.add(this.playerAvatar.root);

    this.clickIndicator = new ClickIndicator();
    this.scene.add(this.clickIndicator.mesh);

    this.entityRenderer = new EntityRenderer(this.scene);
    this.vfxManager = new VfxManager(this.scene);
    this.telegraphRenderer = new TelegraphRenderer(this.scene);

    this.indicatorRenderer = new IndicatorRenderer(this.scene);

    window.addEventListener('resize', () => {
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.cameraController.resize(window.innerWidth / window.innerHeight);
    });
  }

  public applySettings(shadowsEnabled: boolean, edgeScrollSpeed: number): void {
    this.renderer.shadowMap.enabled = shadowsEnabled;
    this.cameraController.edgeScrollSpeed = edgeScrollSpeed;
  }

  public triggerMoveClick(x: number, z: number): void {
    this.clickIndicator.trigger(x, z);
  }

  public projectToScreen(x: number, y: number, z: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, y, z).project(this.cameraController.camera);
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  public render(
    state: GameState,
    events: SimEvent[],
    dt: number,
    pointerScreen: { x: number; y: number }
  ): void {
    this.playerAvatar.sync(state.player, dt);
    this.entityRenderer.sync(
      state.enemies,
      state.projectiles,
      dt,
      this.cameraController.camera
    );
    this.telegraphRenderer.sync(state.telegraphs);
    this.indicatorRenderer.sync(
      this.indicatorMode,
      state.player.position,
      this.indicatorAim,
      state.player.attackRange
    );
    this.vfxManager.consume(events);
    this.vfxManager.update(dt);
    this.clickIndicator.update(dt);
    this.cameraController.update(dt, state.player.position, pointerScreen, state.arena.radius);

    this.renderer.render(this.scene, this.cameraController.camera);
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xaad4ff, 0x162436, 0.85);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xfff5e4, 1.3);
    dir.position.set(14, 26, 12);
    dir.castShadow = true;
    dir.shadow.mapSize.set(2048, 2048);
    dir.shadow.camera.near = 2;
    dir.shadow.camera.far = 70;
    const d = 24;
    dir.shadow.camera.left = -d;
    dir.shadow.camera.right = d;
    dir.shadow.camera.top = d;
    dir.shadow.camera.bottom = -d;
    this.scene.add(dir);
  }

  private buildArena(radius: number): void {
    const floorGeo = new THREE.CircleGeometry(radius, 64);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x132238,
      roughness: 0.9,
      metalness: 0.05,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.receiveShadow = true;
    this.scene.add(floor);

    const borderGeo = new THREE.RingGeometry(radius - 0.15, radius + 0.15, 64);
    borderGeo.rotateX(-Math.PI / 2);
    const borderMat = new THREE.MeshBasicMaterial({ color: 0xc89b3c });
    const border = new THREE.Mesh(borderGeo, borderMat);
    border.position.y = 0.015;
    this.scene.add(border);

    const grid = new THREE.GridHelper(radius * 2, radius, 0x264166, 0x1b304d);
    grid.position.y = 0.01;
    this.scene.add(grid);
  }

  public setIndicator(mode: IndicatorMode, aimWorld: { x: number; z: number } | null): void {
    this.indicatorMode = mode;
    this.indicatorAim = aimWorld;
  }
}