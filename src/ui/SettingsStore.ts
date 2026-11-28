export type QuickCastMode = 'INDICATOR' | 'INSTANT';

export interface GameSettings {
  quickCastMode: QuickCastMode;
  cameraLockedDefault: boolean;
  edgeScrollSpeed: number;
  shadowsEnabled: boolean;
  hudScale: number;
  showSpellCosts: boolean;
}

const STORAGE_KEY = 'lol_ezreal_dodge_settings_v1';

const DEFAULT_SETTINGS: GameSettings = {
  quickCastMode: 'INDICATOR',
  cameraLockedDefault: true,
  edgeScrollSpeed: 24,
  shadowsEnabled: true,
  hudScale: 1.0,
  showSpellCosts: true,
};

export class SettingsStore {
  public current: GameSettings;

  constructor() {
    this.current = this.load();
  }

  public update(partial: Partial<GameSettings>): GameSettings {
    this.current = { ...this.current, ...partial };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.current));
    } catch {
      // Ignore si localStorage est bloqué
    }
    return this.current;
  }

  private load(): GameSettings {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }
}