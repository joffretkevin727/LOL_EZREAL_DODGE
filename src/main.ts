import './styles/hud.css';
import { Simulation } from './core/engine/Simulation';
import { InputController } from './input/InputController';
import { SceneManager } from './render/SceneManager';
import { HudController } from './ui/HudController';

const appContainer = document.getElementById('app')!;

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
  }
);

const FIXED_DT = 1 / 60;
let accumulator = 0;
let lastTime = performance.now();
let fpsSmooth = 60;

function loop(now: number): void {
  requestAnimationFrame(loop);

  const frameDt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  fpsSmooth = fpsSmooth * 0.9 + (frameDt > 0 ? 1 / frameDt : 60) * 0.1;

  input.update(frameDt);

  accumulator += frameDt;
  while (accumulator >= FIXED_DT) {
    simulation.step(FIXED_DT);
    accumulator -= FIXED_DT;
  }

  const events = simulation.drainEvents();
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