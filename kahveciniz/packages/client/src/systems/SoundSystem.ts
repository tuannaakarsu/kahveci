/**
 * Harici ses dosyası gerektirmeyen, Web Audio API tabanlı hafif sentez ses sistemi.
 * Mobil tarayıcılarda ilk dokunuşta otomatik uyanır; HUD'dan susturulabilir.
 */
class SoundSystem {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public playClick(): void {
    this.tone(420, 0.05, "triangle", 0.08);
  }

  public playCash(): void {
    this.tone(660, 0.09, "sine", 0.11, 0);
    this.tone(880, 0.14, "sine", 0.11, 0.07);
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

  public playAlert(): void {
    this.tone(260, 0.12, "sawtooth", 0.06, 0);
    this.tone(200, 0.16, "sawtooth", 0.06, 0.1);
  }

  public playTrash(): void {
    this.tone(180, 0.08, "triangle", 0.1, 0);
    this.tone(125, 0.12, "sine", 0.1, 0.05);
  }

  private tone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0,
  ): void {
    if (this.muted || typeof window === "undefined") {
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        return;
      }
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        void this.ctx.resume();
      }

      const start = this.ctx.currentTime + delaySec;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + durationSec);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + durationSec + 0.02);
    } catch {
      // Ses başlatılamazsa sessizce geç
    }
  }
}

export const soundSystem = new SoundSystem();

