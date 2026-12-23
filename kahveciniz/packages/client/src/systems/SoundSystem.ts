import { settingsStore } from "./SettingsStore.js";

// Sakin 4 akorlu kafe lo-fi armonisi (Hz): Fmaj7 -> Em7 -> Dm7 -> Cmaj7
const CAFE_CHORDS: ReadonlyArray<readonly number[]> = [
  [174.61, 220.0, 261.63, 329.63],
  [164.81, 196.0, 246.94, 293.66],
  [146.83, 174.61, 220.0, 261.63],
  [130.81, 164.81, 196.0, 246.94],
];

const CHORD_INTERVAL_MS = 2600;

/**
 * N1c: Harici ses dosyası gerektirmeyen, Web Audio API tabanlı sentez ses & müzik motoru.
 * - İlk kullanıcı dokunuşunda otomatik uyanır (mobil Safari/Chrome uyumlu).
 * - Sayfa arka plana geçince (visibilitychange/pagehide) müzik durur, dönünce devam eder.
 * - Ayarlar panelinden Ses Efektleri ve Müzik bağımsız açılıp kapatılabilir.
 * - Titreşim iOS'ta desteklenmediği için sessizce atlanır.
 */
class SoundSystem {
  private ctx: AudioContext | null = null;
  private unlocked = false;
  private musicTimer: number | null = null;
  private chordIndex = 0;
  private pageHidden = false;

  constructor() {
    if (typeof window !== "undefined" && typeof document !== "undefined") {
      const unlockOnce = (): void => {
        this.unlock();
        window.removeEventListener("pointerdown", unlockOnce);
        window.removeEventListener("keydown", unlockOnce);
      };
      window.addEventListener("pointerdown", unlockOnce, { passive: true });
      window.addEventListener("keydown", unlockOnce, { passive: true });

      document.addEventListener("visibilitychange", () => {
        this.pageHidden = document.hidden;
        if (this.pageHidden) {
          this.stopMusicLoop();
          if (this.ctx && this.ctx.state === "running") {
            void this.ctx.suspend();
          }
        } else {
          if (this.ctx && this.ctx.state === "suspended") {
            void this.ctx.resume();
          }
          if (this.unlocked && settingsStore.get().musicEnabled) {
            this.startMusicLoop();
          }
        }
      });

      window.addEventListener("pagehide", () => {
        this.stopMusicLoop();
      });

      settingsStore.onChange((s) => {
        if (!this.unlocked) return;
        if (s.musicEnabled && !this.pageHidden) {
          this.startMusicLoop();
        } else {
          this.stopMusicLoop();
        }
      });
    }
  }

  public unlock(): void {
    this.unlocked = true;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume();
    }
    if (settingsStore.get().musicEnabled && !this.pageHidden) {
      this.startMusicLoop();
    }
  }

  public isMuted(): boolean {
    return !settingsStore.get().sfxEnabled;
  }

  public toggleMute(): boolean {
    const nextEnabled = !settingsStore.get().sfxEnabled;
    settingsStore.update({ sfxEnabled: nextEnabled });
    return !nextEnabled;
  }

  public vibrate(pattern: number | number[] = 14): void {
    if (!settingsStore.get().hapticsEnabled || !settingsStore.isHapticsSupported()) {
      return;
    }
    try {
      navigator.vibrate(pattern);
    } catch {
      // iOS veya kısıtlı tarayıcıda sessizce atla
    }
  }

  public playClick(): void {
    this.tone(420, 0.05, "triangle", 0.075);
  }

  public playOrderTaken(): void {
    // Yumuşak kasa/zil tınısı
    this.tone(587.33, 0.07, "triangle", 0.09, 0);
    this.tone(880.0, 0.12, "sine", 0.09, 0.055);
  }

  public playCash(): void {
    this.tone(660, 0.09, "sine", 0.1, 0);
    this.tone(880, 0.14, "sine", 0.1, 0.07);
  }

  public playServe(): void {
    this.tone(523.25, 0.08, "sine", 0.09, 0);
    this.tone(659.25, 0.09, "sine", 0.095, 0.06);
    this.tone(783.99, 0.15, "sine", 0.1, 0.12);
    this.vibrate(14);
  }

  public playBrewStart(): void {
    this.tone(240, 0.12, "sine", 0.08, 0);
    this.tone(320, 0.14, "triangle", 0.07, 0.08);
  }

  public playBrewReady(): void {
    this.tone(587, 0.09, "sine", 0.1, 0);
    this.tone(784, 0.16, "sine", 0.1, 0.08);
  }

  public playClean(): void {
    this.tone(520, 0.08, "sine", 0.09, 0);
    this.tone(740, 0.09, "sine", 0.09, 0.06);
    this.tone(980, 0.15, "sine", 0.1, 0.12);
  }

  public playLevelUp(): void {
    // Neşeli 4 notalı seviye atlama arpeji (C5 -> E5 -> G5 -> C6)
    this.tone(523.25, 0.11, "triangle", 0.11, 0);
    this.tone(659.25, 0.11, "triangle", 0.11, 0.09);
    this.tone(783.99, 0.12, "triangle", 0.11, 0.18);
    this.tone(1046.5, 0.26, "sine", 0.12, 0.27);
    this.vibrate([18, 40, 24]);
  }

  public playAlert(): void {
    this.tone(260, 0.12, "sawtooth", 0.055, 0);
    this.tone(200, 0.16, "sawtooth", 0.055, 0.1);
    this.vibrate([20, 30, 20]);
  }

  public playTrash(): void {
    this.tone(180, 0.08, "triangle", 0.09, 0);
    this.tone(125, 0.12, "sine", 0.09, 0.05);
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null || typeof window === "undefined") {
      return;
    }
    this.playNextCafeChord();
    this.musicTimer = window.setInterval(() => {
      if (this.pageHidden || !settingsStore.get().musicEnabled) {
        this.stopMusicLoop();
        return;
      }
      this.playNextCafeChord();
    }, CHORD_INTERVAL_MS);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null && typeof window !== "undefined") {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private playNextCafeChord(): void {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== "running" || !settingsStore.get().musicEnabled) {
      return;
    }
    const chord = CAFE_CHORDS[this.chordIndex % CAFE_CHORDS.length];
    this.chordIndex = (this.chordIndex + 1) % CAFE_CHORDS.length;
    if (!chord) return;

    const now = ctx.currentTime;
    chord.forEach((freq, idx) => {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === 0 ? "sine" : "triangle";
        osc.frequency.setValueAtTime(freq, now + idx * 0.04);

        const peak = idx === 0 ? 0.024 : 0.016;
        const start = now + idx * 0.04;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(peak, start + 0.35);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 2.45);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 2.5);
      } catch {
        // Yoksay
      }
    });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") {
      return null;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        return null;
      }
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private tone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0,
  ): void {
    if (!settingsStore.get().sfxEnabled) {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }
    try {
      if (ctx.state === "suspended" && !this.pageHidden) {
        void ctx.resume();
      }
      const start = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + durationSec);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + durationSec + 0.02);
    } catch {
      // Ses başlatılamazsa sessizce geç
    }
  }
}

export const soundSystem = new SoundSystem();
