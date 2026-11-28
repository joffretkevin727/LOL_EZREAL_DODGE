import './styles/hud.css';
import './styles/menus.css';
import { Simulation } from './core/engine/Simulation';
import { InputController } from './input/InputController';
import { SceneManager } from './render/SceneManager';
import { HudController } from './ui/HudController';
import { MenuController } from './ui/MenuController';
import { GameSettings, SettingsStore } from './ui/SettingsStore';

const appContainer = document.getElementById('app')!;

const settingsStore = new SettingsStore();
const simulation = new Simulation();
const sceneManager = new SceneManager(appContainer, simulation.state);
const hud = new HudController(() => simulation.enqueueCommand({ type: 'RESTART' }));

const input = new InputController(
  sceneManager.renderer.domElement,
  sceneManager.cameraController.camera,
  {
    onCommand: (cmd) => simulation.enqueueCommand(cmd),
    onMoveClickVisual: (x, z) => sceneManager.triggerMoveClick(x, z),
    onToggleCameraLock: () => sceneManager.cameraController.toggleLock(),
    onCenterCameraHold: (active) => sceneManager.cameraController.setCenterHeld(active),
    onCameraDrag: (dx, dy) =>
      sceneManager.cameraController.panByScreenDelta(dx, dy, simulation.state.arena.radius),
    onZoomDelta: (deltaY) => sceneManager.cameraController.addZoom(deltaY),
    onIndicatorChange: (mode, aim) => sceneManager.setIndicator(mode, aim),
    onTogglePause: () => simulation.togglePause(),
  }
);

function applySettings(s: GameSettings): void {
  input.quickCastMode = s.quickCastMode;
  sceneManager.applySettings(s.shadowsEnabled, s.edgeScrollSpeed);
  hud.applySettings(s.hudScale, s.showSpellCosts);
}

applySettings(settingsStore.current);

const menuController = new MenuController(settingsStore, {
  onStartGame: (mode, difficulty, startLevel, autoLevelUp) => {
    sceneManager.cameraController.isLocked = settingsStore.current.cameraLockedDefault;
    simulation.startGame(mode, difficulty, startLevel, autoLevelUp);
  },
  onResume: () => simulation.setPhase('PLAYING'),
  onRestart: () => simulation.reset(),
  onReturnToMenu: () => simulation.setPhase('MENU'),
  onSettingsChanged: (s) => applySettings(s),
});

const FIXED_DT = 1 / 60;
let accumulator = 0;
let lastTime = performance.now();
let fpsSmooth = 60;

function loop(now: number): void {
  requestAnimationFrame(loop);

  const frameDt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  fpsSmooth = fpsSmooth * 0.9 + (frameDt > 0 ? 1 / frameDt : 60) * 0.1;

  if (simulation.state.phase === 'PLAYING') {
    input.update(frameDt);
  }

  accumulator += frameDt;
  while (accumulator >= FIXED_DT) {
    simulation.step(FIXED_DT);
    accumulator -= FIXED_DT;
  }

  const events = simulation.drainEvents();
  menuController.syncPhase(simulation.state.phase);
  hud.spawnEvents(events, (x, y, z) => sceneManager.projectToScreen(x, y, z));
  hud.update(
    frameDt,
    simulation.state,
    fpsSmooth,
    sceneManager.cameraController.isLocked,
    simulation.getEffectiveAttackSpeed()
  );

  sceneManager.render(simulation.state, events, frameDt, input.pointerScreen);
}

requestAnimationFrame(loop);