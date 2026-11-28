import { Difficulty, GameMode, GamePhase } from '../core/engine/Types';
import { GameSettings, QuickCastMode, SettingsStore } from './SettingsStore';

export interface MenuCallbacks {
  onStartGame: (mode: GameMode, difficulty: Difficulty) => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnToMenu: () => void;
  onSettingsChanged: (settings: GameSettings) => void;
}

export class MenuController {
  private readonly mainMenu = document.getElementById('main-menu')!;
  private readonly pauseMenu = document.getElementById('pause-menu')!;
  private readonly settingsModal = document.getElementById('settings-modal')!;

  private selectedMode: GameMode = 'SURVIVAL';
  private selectedDifficulty: Difficulty = 'NORMAL';
  private settingsReturnTarget: 'MAIN' | 'PAUSE' = 'MAIN';

  constructor(
    private readonly settingsStore: SettingsStore,
    private readonly callbacks: MenuCallbacks
  ) {
    this.bindMainMenu();
    this.bindPauseMenu();
    this.bindSettingsModal();
    this.syncSettingsInputs();
  }

  public syncPhase(phase: GamePhase): void {
    this.mainMenu.classList.toggle('visible', phase === 'MENU');
    this.pauseMenu.classList.toggle('visible', phase === 'PAUSED');
    if (phase === 'PLAYING' || phase === 'GAME_OVER') {
      this.settingsModal.classList.remove('visible');
    }
  }

  private bindMainMenu(): void {
    this.mainMenu.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedMode = btn.dataset.mode as GameMode;
        this.mainMenu.querySelectorAll('[data-mode]').forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
      });
    });

    this.mainMenu.querySelectorAll<HTMLButtonElement>('[data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedDifficulty = btn.dataset.diff as Difficulty;
        this.mainMenu.querySelectorAll('[data-diff]').forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
      });
    });

    document.getElementById('btn-play')!.addEventListener('click', () => {
      this.callbacks.onStartGame(this.selectedMode, this.selectedDifficulty);
    });

    document.getElementById('btn-open-settings')!.addEventListener('click', () => {
      this.settingsReturnTarget = 'MAIN';
      this.mainMenu.classList.remove('visible');
      this.settingsModal.classList.add('visible');
    });
  }

  private bindPauseMenu(): void {
    document.getElementById('btn-resume')!.addEventListener('click', () => {
      this.callbacks.onResume();
    });

    document.getElementById('btn-pause-restart')!.addEventListener('click', () => {
      this.callbacks.onRestart();
    });

    document.getElementById('btn-pause-settings')!.addEventListener('click', () => {
      this.settingsReturnTarget = 'PAUSE';
      this.pauseMenu.classList.remove('visible');
      this.settingsModal.classList.add('visible');
    });

    document.getElementById('btn-to-menu')!.addEventListener('click', () => {
      this.callbacks.onReturnToMenu();
    });

    document.getElementById('btn-gameover-menu')!.addEventListener('click', () => {
      this.callbacks.onReturnToMenu();
    });
  }

  private bindSettingsModal(): void {
    const castSelect = document.getElementById('set-quickcast') as HTMLSelectElement;
    const camLockCheck = document.getElementById('set-camlock') as HTMLInputElement;
    const edgeSpeedRange = document.getElementById('set-edgespeed') as HTMLInputElement;
    const edgeSpeedVal = document.getElementById('set-edgespeed-val')!;
    const shadowsCheck = document.getElementById('set-shadows') as HTMLInputElement;

    const apply = () => {
      const updated = this.settingsStore.update({
        quickCastMode: castSelect.value as QuickCastMode,
        cameraLockedDefault: camLockCheck.checked,
        edgeScrollSpeed: Number(edgeSpeedRange.value),
        shadowsEnabled: shadowsCheck.checked,
      });
      edgeSpeedVal.textContent = `${updated.edgeScrollSpeed}`;
      this.callbacks.onSettingsChanged(updated);
    };

    castSelect.addEventListener('change', apply);
    camLockCheck.addEventListener('change', apply);
    edgeSpeedRange.addEventListener('input', apply);
    shadowsCheck.addEventListener('change', apply);

    document.getElementById('btn-close-settings')!.addEventListener('click', () => {
      this.settingsModal.classList.remove('visible');
      if (this.settingsReturnTarget === 'MAIN') {
        this.mainMenu.classList.add('visible');
      } else {
        this.pauseMenu.classList.add('visible');
      }
    });
  }

  private syncSettingsInputs(): void {
    const s = this.settingsStore.current;
    (document.getElementById('set-quickcast') as HTMLSelectElement).value = s.quickCastMode;
    (document.getElementById('set-camlock') as HTMLInputElement).checked = s.cameraLockedDefault;
    (document.getElementById('set-edgespeed') as HTMLInputElement).value = String(s.edgeScrollSpeed);
    document.getElementById('set-edgespeed-val')!.textContent = String(s.edgeScrollSpeed);
    (document.getElementById('set-shadows') as HTMLInputElement).checked = s.shadowsEnabled;
  }
}