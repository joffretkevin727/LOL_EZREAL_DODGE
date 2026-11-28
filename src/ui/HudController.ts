import { GameState, SimEvent } from '../core/engine/Types';
import { SPELL_CONFIG } from '../core/engine/Config';

interface FloatingText {
  el: HTMLDivElement;
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

export class HudController {
  private readonly hudDebug = document.getElementById('hud-debug')!;
  private readonly hudSpells = document.getElementById('hud-spells')!;
  private readonly hudBottomDock = document.getElementById('hud-bottom-dock')!;
  private readonly hudStats = document.getElementById('hud-stats-panel')!;
  private readonly hudManaFill = document.getElementById('hud-mana-fill')!;
  private readonly hudHpText = document.getElementById('hud-hp-text')!;
  private readonly hudHpFill = document.getElementById('hud-hp-fill')!;
  private readonly hudManaText = document.getElementById('hud-mana-text')!;
  private readonly hudWave = document.getElementById('hud-wave')!;

  private readonly damageLayer = document.getElementById('damage-layer')!;
  private readonly gameOverOverlay = document.getElementById('game-over-overlay')!;
  private readonly gameOverStats = document.getElementById('game-over-stats')!;
  private readonly floatingTexts: FloatingText[] = [];
  private showSpellCosts = true;

  constructor(onRestart: () => void) {
    const btnRestart = document.getElementById('btn-restart')!;
    btnRestart.addEventListener('click', onRestart);
  }

  public applySettings(hudScale: number, showSpellCosts: boolean): void {
    this.hudBottomDock.style.setProperty('--hud-scale', String(hudScale));
    this.showSpellCosts = showSpellCosts;
  }

  public spawnEvents(
    events: SimEvent[],
    projectToScreen: (x: number, y: number, z: number) => { x: number; y: number }
  ): void {
    for (const ev of events) {
      if (ev.type === 'HIT') {
        this.pushFloatingText(
          projectToScreen(ev.x, 2.3, ev.z),
          ev.isWDetonation ? `${ev.damage}!` : `${ev.damage}`,
          ev.isWDetonation ? '#ffd166' : ev.kind === 'Q' ? '#48dbfb' : '#ffffff',
          ev.isWDetonation ? 20 : 15
        );
      } else if (ev.type === 'PLAYER_HIT') {
        this.pushFloatingText(projectToScreen(ev.x, 2.2, ev.z), `-${ev.damage}`, '#ff4d4f', 18);
      } else if (ev.type === 'DODGE') {
        this.pushFloatingText(projectToScreen(ev.x, 2.4, ev.z), 'ESQUIVE!', '#2ecc71', 16);
      }
    }
  }

  public update(
    dt: number,
    state: GameState,
    fps: number,
    isCameraLocked: boolean,
    effectiveAttackSpeed: number
  ): void {
    const inMenu = state.phase === 'MENU';
    const display = inMenu ? 'none' : '';
    this.hudDebug.style.display = display;
    this.hudWave.style.display = display;
    this.hudBottomDock.style.display = display;
    document.getElementById('hud-controls')!.style.display = display;
    if (inMenu) return;
    this.updateFloatingTexts(dt);

    const { player } = state;
    const camMode = isCameraLocked ? 'Verrouillée' : 'Libre';

    this.hudDebug.innerHTML = `
      <div><strong>LoL Dodge & Ezreal</strong></div>
      <div>FPS : <span class="accent">${Math.round(fps)}</span> | Caméra : <span class="accent">${camMode}</span></div>
      <div>État : <span class="accent">${player.animState}</span> | AS : <span class="accent">${effectiveAttackSpeed.toFixed(2)}/s</span></div>
    `;

    const passivePct = (player.passiveTimer / player.passiveDuration) * 100;
    const slot = (keyLabel: string, name: string, cd: number, manaCost: number) => {
      const oom = manaCost > 0 && player.mana < manaCost;
      return `
        <div class="spell-slot ${oom ? 'oom' : ''}">
          <span class="spell-key">${keyLabel}</span>
          ${this.showSpellCosts && manaCost > 0 ? `<span class="spell-cost">${manaCost}</span>` : ''}
          <span class="spell-name">${name}</span>
          ${cd > 0 ? `<div class="spell-cd-overlay">${cd.toFixed(1)}</div>` : ''}
        </div>
      `;
    };

    this.hudSpells.innerHTML = `
      <div class="spell-slot passive">
        <span class="spell-key">PASSIF</span>
        <span class="spell-name">${player.passiveStacks} / ${player.passiveMaxStacks}</span>
        <div class="passive-bar" style="width:${passivePct}%"></div>
      </div>
      ${slot('A / Q', 'Tir', player.cooldowns.Q, SPELL_CONFIG.Q.manaCost)}
      ${slot('Z / W', 'Flux', player.cooldowns.W, SPELL_CONFIG.W.manaCost)}
      ${slot('E', 'Blink', player.cooldowns.E, SPELL_CONFIG.E.manaCost)}
      ${slot('R', 'Ultime', player.cooldowns.R, SPELL_CONFIG.R.manaCost)}
      ${slot('D / F', 'Flash', player.cooldowns.FLASH, SPELL_CONFIG.FLASH.manaCost)}
    `;

    this.hudWave.innerHTML = `
      <div>Vague : <span class="accent">${state.wave}</span></div>
      <div>Robots : <span class="accent">${state.enemies.length}</span></div>
      <div>Kills : <span class="accent">${state.kills}</span></div>
      <div>Esquives : <span class="accent">${state.dodges}</span></div>
    `;

    const xpPct = player.level >= 18 ? 100 : (player.xp / player.xpToNext) * 100;
    const cdrPct = Math.round((1 - 100 / (100 + player.abilityHaste)) * 100);
    this.hudStats.innerHTML = `
      <div class="stats-header">
        <span>Ezreal</span>
        <span class="accent">Niv. ${player.level}</span>
      </div>
      <div class="xp-bar-bg"><div class="xp-bar-fill" style="width:${xpPct}%"></div></div>
      <div class="stats-grid">
        <div>AD : <b>${player.ad}</b></div>
        <div>AS : <b>${effectiveAttackSpeed.toFixed(2)}</b></div>
        <div>AH : <b>${player.abilityHaste}</b> (${cdrPct}%)</div>
        <div>MS : <b>${Math.round(player.moveSpeed * 65)}</b></div>
      </div>
    `;

    const manaPct = Math.max(0, (player.mana / player.maxMana) * 100);
    const hpPct = Math.max(0, (player.hp / player.maxHp) * 100);
    this.hudHpFill.style.width = `${hpPct}%`;
    this.hudHpText.textContent = `${Math.floor(player.hp)} / ${player.maxHp}`;
    this.hudManaFill.style.width = `${manaPct}%`;
    this.hudManaText.textContent = `${Math.floor(player.mana)} / ${player.maxMana} (+${player.manaRegen}/s)`;

    if (state.phase === 'GAME_OVER') {
      this.gameOverOverlay.classList.add('visible');
      this.gameOverStats.innerHTML = `Vague atteinte : <span class="accent">${state.wave}</span> &nbsp;|&nbsp; Kills : <span class="accent">${state.kills}</span> &nbsp;|&nbsp; Esquives : <span class="accent">${state.dodges}</span>`;
    } else {
      this.gameOverOverlay.classList.remove('visible');
    }
  }

  private pushFloatingText(
    screen: { x: number; y: number },
    text: string,
    color: string,
    fontSize: number
  ): void {
    const el = document.createElement('div');
    el.className = 'dmg-float';
    el.textContent = text;
    el.style.color = color;
    el.style.fontSize = `${fontSize}px`;
    this.damageLayer.appendChild(el);

    this.floatingTexts.push({
      el,
      x: screen.x + (Math.random() - 0.5) * 24,
      y: screen.y,
      life: 0.65,
      maxLife: 0.65,
    });
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.el.remove();
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y -= 42 * dt;
      ft.el.style.left = `${ft.x}px`;
      ft.el.style.top = `${ft.y}px`;
      ft.el.style.opacity = `${ft.life / ft.maxLife}`;
    }
  }
}