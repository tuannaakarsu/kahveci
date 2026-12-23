import { ASSIST_MODE_STORAGE_KEY } from "../ui/BrewSelectModal.js";

const SETTINGS_STORAGE_KEY = "kahveciniz_settings_v1";

export type FontScaleMode = "normal" | "large";

export interface AppSettings {
  sfxEnabled: boolean;
  musicEnabled: boolean;
  hapticsEnabled: boolean;
  assistMode: boolean;
  fontScale: FontScaleMode;
}

type SettingsListener = (settings: AppSettings) => void;

const DEFAULT_SETTINGS: AppSettings = {
  sfxEnabled: true,
  musicEnabled: true,
  hapticsEnabled: true,
  assistMode: true,
  fontScale: "normal",
};

/**
 * N1b: Kalıcı istemci ayarları deposu (localStorage).
 * Ses, müzik, titreşim, yardımcı mod ve yazı boyutu ayarlarını yönetir.
 */
class SettingsStore {
  private current: AppSettings;
  private readonly listeners = new Set<SettingsListener>();

  constructor() {
    this.current = this.load();
  }

  public get(): AppSettings {
    return { ...this.current };
  }

  public isHapticsSupported(): boolean {
    return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
  }

  public update(patch: Partial<AppSettings>): AppSettings {
    this.current = { ...this.current, ...patch };
    this.save();
    const snapshot = this.get();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
    return snapshot;
  }

  public onChange(listener: SettingsListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private load(): AppSettings {
    try {
      const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      const assistLegacy = window.localStorage.getItem(ASSIST_MODE_STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as Partial<AppSettings>) : {};
      return {
        sfxEnabled: typeof parsed.sfxEnabled === "boolean" ? parsed.sfxEnabled : DEFAULT_SETTINGS.sfxEnabled,
        musicEnabled: typeof parsed.musicEnabled === "boolean" ? parsed.musicEnabled : DEFAULT_SETTINGS.musicEnabled,
        hapticsEnabled:
          typeof parsed.hapticsEnabled === "boolean" ? parsed.hapticsEnabled : DEFAULT_SETTINGS.hapticsEnabled,
        assistMode:
          typeof parsed.assistMode === "boolean"
            ? parsed.assistMode
            : assistLegacy !== null
              ? assistLegacy !== "false"
              : DEFAULT_SETTINGS.assistMode,
        fontScale: parsed.fontScale === "large" ? "large" : "normal",
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  private save(): void {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.current));
      window.localStorage.setItem(ASSIST_MODE_STORAGE_KEY, this.current.assistMode ? "true" : "false");
    } catch {
      // Depolama erişilemezse bellekte devam et
    }
  }
}

export const settingsStore = new SettingsStore();

