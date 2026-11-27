import { Simulation } from './core/engine/Simulation';
import { InputController } from './input/InputController';
import { SceneManager } from './render/SceneManager';

const appContainer = document.getElementById('app')!;
const hudDebug = document.getElementById('hud-debug')!;

const simulation = new Simulation();
const sceneManager = new SceneManager(appContainer, simulation.state);

const input = new InputController(
  sceneManager.renderer.domElement,
  sceneManager.cameraController.camera,
  {
    onCommand: (cmd) => simulation.enqueueCommand(cmd),
    onMoveClickVisual: (x, z) => sceneManager.triggerMoveClick(x, z),
    onToggleCameraLock: () => sceneManager.cameraController.toggleLock(),
    onCenterCameraHold: (active) => sceneManager.cameraController.setCenterHeld(active),
    onZoomDelta: (deltaY) => sceneManager.cameraController.addZoom(deltaY),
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

  sceneManager.render(simulation.state, frameDt, input.pointerScreen);
  updateDebugHud();
}

function updateDebugHud(): void {
  const { player } = simulation.state;
  const camMode = sceneManager.cameraController.isLocked ? 'Verrouillée (Y)' : 'Libre (Y)';
  hudDebug.innerHTML = `
    <div><strong>Jalon 1 — Socle & Déplacement</strong></div>
    <div>FPS : <span class="accent">${Math.round(fpsSmooth)}</span> | Caméra : <span class="accent">${camMode}</span></div>
    <div>État : <span class="accent">${player.animState}</span></div>
    <div>Pos : (${player.position.x.toFixed(2)}, ${player.position.z.toFixed(2)})</div>
  `;
}

requestAnimationFrame(loop);