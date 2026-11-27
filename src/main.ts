import { Simulation } from './core/engine/Simulation';
import { SimEvent } from './core/engine/Types';
import { InputController } from './input/InputController';
import { SceneManager } from './render/SceneManager';

const appContainer = document.getElementById('app')!;
const hudDebug = document.getElementById('hud-debug')!;
const hudSpells = document.getElementById('hud-spells')!;
const damageLayer = document.getElementById('damage-layer')!;

const hudWave = document.getElementById('hud-wave')!;
const hudHpFill = document.getElementById('hud-hp-fill')!;
const hudHpText = document.getElementById('hud-hp-text')!;
const gameOverOverlay = document.getElementById('game-over-overlay')!;
const gameOverStats = document.getElementById('game-over-stats')!;
const btnRestart = document.getElementById('btn-restart')!;

const simulation = new Simulation();
btnRestart.addEventListener('click', () => {
  simulation.enqueueCommand({ type: 'RESTART' });
});
const sceneManager = new SceneManager(appContainer, simulation.state);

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
  }
);

interface FloatingText {
  el: HTMLDivElement;
  x: number;
  y: number;
  life: number;
  maxLife: number;
}
const floatingTexts: FloatingText[] = [];

function spawnFloatingDamage(events: SimEvent[]): void {
  for (const ev of events) {
    if (ev.type === 'HIT') {
      pushFloatingText(
        ev.x,
        2.3,
        ev.z,
        ev.isWDetonation ? `${ev.damage}!` : `${ev.damage}`,
        ev.isWDetonation ? '#ffd166' : ev.kind === 'Q' ? '#48dbfb' : '#ffffff',
        ev.isWDetonation ? 20 : 15
      );
    } else if (ev.type === 'PLAYER_HIT') {
      pushFloatingText(ev.x, 2.2, ev.z, `-${ev.damage}`, '#ff4d4f', 18);
    } else if (ev.type === 'DODGE') {
      pushFloatingText(ev.x, 2.4, ev.z, 'ESQUIVE!', '#2ecc71', 16);
    }
  }
}

function pushFloatingText(x: number, y: number, z: number, text: string, color: string, fontSize: number): void {
  const screen = sceneManager.projectToScreen(x, y, z);
  const el = document.createElement('div');
  el.className = 'dmg-float';
  el.textContent = text;
  el.style.color = color;
  el.style.fontSize = `${fontSize}px`;
  damageLayer.appendChild(el);

  floatingTexts.push({
    el,
    x: screen.x + (Math.random() - 0.5) * 24,
    y: screen.y,
    life: 0.65,
    maxLife: 0.65,
  });
}

function updateFloatingTexts(dt: number): void {
  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const ft = floatingTexts[i];
    ft.life -= dt;
    if (ft.life <= 0) {
      ft.el.remove();
      floatingTexts.splice(i, 1);
      continue;
    }
    ft.y -= 42 * dt;
    ft.el.style.left = `${ft.x}px`;
    ft.el.style.top = `${ft.y}px`;
    ft.el.style.opacity = `${ft.life / ft.maxLife}`;
  }
}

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
  spawnFloatingDamage(events);
  updateFloatingTexts(frameDt);

  sceneManager.render(simulation.state, events, frameDt, input.pointerScreen);
  updateHud();
}

function updateHud(): void {
  const { player } = simulation.state;
  const camMode = sceneManager.cameraController.isLocked ? 'Verrouillée' : 'Libre';
  const as = simulation.getEffectiveAttackSpeed().toFixed(2);

  hudDebug.innerHTML = `
    <div><strong>Jalon 2 — Kit d'Ezreal</strong></div>
    <div>FPS : <span class="accent">${Math.round(fpsSmooth)}</span> | Caméra : <span class="accent">${camMode}</span></div>
    <div>État : <span class="accent">${player.animState}</span> | AS : <span class="accent">${as}/s</span></div>
  `;

  const passivePct = (player.passiveTimer / player.passiveDuration) * 100;
  const slot = (keyLabel: string, name: string, cd: number) => `
    <div class="spell-slot">
      <span class="spell-key">${keyLabel}</span>
      <span class="spell-name">${name}</span>
      ${cd > 0 ? `<div class="spell-cd-overlay">${cd.toFixed(1)}</div>` : ''}
    </div>
  `;

  hudSpells.innerHTML = `
    <div class="spell-slot passive">
      <span class="spell-key">PASSIF</span>
      <span class="spell-name">${player.passiveStacks} / ${player.passiveMaxStacks}</span>
      <div class="passive-bar" style="width:${passivePct}%"></div>
    </div>
    ${slot('A / Q', 'Tir', player.cooldowns.Q)}
    ${slot('Z / W', 'Flux', player.cooldowns.W)}
    ${slot('E', 'Blink', player.cooldowns.E)}
  `;

  const s = simulation.state;
  hudWave.innerHTML = `
    <div>Vague : <span class="accent">${s.wave}</span></div>
    <div>Robots : <span class="accent">${s.enemies.length}</span></div>
    <div>Kills : <span class="accent">${s.kills}</span></div>
    <div>Esquives : <span class="accent">${s.dodges}</span></div>
  `;

  const hpPct = Math.max(0, (player.hp / player.maxHp) * 100);
  hudHpFill.style.width = `${hpPct}%`;
  hudHpText.textContent = `${Math.ceil(player.hp)} / ${player.maxHp} PV`;

  if (s.phase === 'GAME_OVER') {
    gameOverOverlay.classList.add('visible');
    gameOverStats.innerHTML = `Vague atteinte : <span class="accent">${s.wave}</span> &nbsp;|&nbsp; Kills : <span class="accent">${s.kills}</span> &nbsp;|&nbsp; Esquives : <span class="accent">${s.dodges}</span>`;
  } else {
    gameOverOverlay.classList.remove('visible');
  }
}

requestAnimationFrame(loop);