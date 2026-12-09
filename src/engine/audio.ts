// ============================================================================
// Procedural Web Audio Synthesizer — Zero External Assets, 100% Tactile SFX
// ============================================================================

class AudioManager {
  private ctx: AudioContext | null = null;
  private sfxVolume = 0.65;
  private bgmVolume = 0.25;
  private bgmEnabled = true;
  private bgmTimer: number | null = null;
  private bgmMode: 'hub' | 'service' | 'raid' = 'hub';
  private bgmStep = 0;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.bgmEnabled && this.bgmTimer === null) {
      this.startBgmLoop();
    }
  }

  public setSettings(sfxVol: number, bgmVol: number, bgmOn: boolean): void {
    this.sfxVolume = Math.max(0, Math.min(1, sfxVol));
    this.bgmVolume = Math.max(0, Math.min(1, bgmVol));
    this.bgmEnabled = bgmOn;
    if (!bgmOn && this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    } else if (bgmOn && this.ctx && this.bgmTimer === null) {
      this.startBgmLoop();
    }
  }

  public setBgmMode(mode: 'hub' | 'service' | 'raid'): void {
    this.bgmMode = mode;
    this.bgmStep = 0;
  }

  private createNoiseBuffer(duration: number): AudioBuffer | null {
    if (!this.ctx) return null;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainScale = 0.22,
    delay = 0
  ): void {
    if (!this.ctx || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    const vol = gainScale * this.sfxVolume;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playFilteredNoise(
    duration: number,
    filterType: BiquadFilterType,
    freq: number,
    q: number,
    gainScale = 0.2,
    delay = 0
  ): void {
    if (!this.ctx || this.sfxVolume <= 0.01) return;
    const buf = this.createNoiseBuffer(duration);
    if (!buf) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(q, now);
    const gain = this.ctx.createGain();
    const vol = gainScale * this.sfxVolume;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  // ---- Culinary & Action SFX ----
  public playChop(): void {
    this.unlock();
    const pitch = 180 + Math.random() * 50;
    this.playTone(pitch, 75, 0.075, 'triangle', 0.34);
    this.playFilteredNoise(0.045, 'highpass', 2400, 1.2, 0.16);
  }

  public playDoughStretch(): void {
    this.unlock();
    this.playTone(140, 220, 0.12, 'sine', 0.2);
    this.playFilteredNoise(0.11, 'bandpass', 700, 1.5, 0.14);
  }

  public playWokToss(): void {
    this.unlock();
    // Roaring flame whoosh + wok ring
    this.playFilteredNoise(0.28, 'bandpass', 420, 0.8, 0.32);
    this.playFilteredNoise(0.22, 'highpass', 3200, 1.0, 0.15, 0.03);
    this.playTone(340, 620, 0.12, 'triangle', 0.16);
  }

  public playSizzle(): void {
    if (!this.ctx || this.sfxVolume <= 0.01) return;
    this.playFilteredNoise(0.14, 'highpass', 3800 + Math.random() * 1200, 0.9, 0.09);
  }

  public playFlip(): void {
    this.unlock();
    this.playTone(280, 520, 0.09, 'triangle', 0.22);
    this.playFilteredNoise(0.16, 'highpass', 3400, 1.1, 0.18, 0.04);
  }

  public playOvenRotate(): void {
    this.unlock();
    this.playFilteredNoise(0.18, 'bandpass', 950, 1.8, 0.18);
    this.playTone(180, 130, 0.14, 'sine', 0.14);
  }

  public playPour(): void {
    this.unlock();
    for (let i = 0; i < 4; i++) {
      this.playTone(360 + i * 95, 520 + i * 110, 0.07, 'sine', 0.13, i * 0.045);
    }
    this.playFilteredNoise(0.22, 'bandpass', 2200, 1.5, 0.12);
  }

  public playStackDrop(layerIdx = 0): void {
    this.unlock();
    const base = 190 + layerIdx * 28;
    this.playTone(base, base * 0.65, 0.09, 'sine', 0.28);
  }

  public playDing(): void {
    this.unlock();
    this.playTone(1318.5, 1318.5, 0.45, 'sine', 0.25);
    this.playTone(2637, 2637, 0.3, 'sine', 0.1);
  }

  public playCoin(combo = 1): void {
    this.unlock();
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
    const idx = Math.min(scale.length - 2, Math.max(0, combo - 1));
    this.playTone(scale[idx], scale[idx], 0.14, 'triangle', 0.22);
    this.playTone(scale[idx + 1], scale[idx + 1], 0.22, 'sine', 0.24, 0.07);
  }

  public playPerfectFanfare(): void {
    this.unlock();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.playTone(n, n, 0.28, 'triangle', 0.22, i * 0.065));
  }

  public playError(): void {
    this.unlock();
    this.playTone(200, 130, 0.18, 'sawtooth', 0.16);
  }

  public playThiefSlap(): void {
    this.unlock();
    this.playTone(460, 120, 0.11, 'square', 0.22);
    this.playTone(784, 1046, 0.2, 'triangle', 0.2, 0.08);
  }

  // ---- Tarkov UI & Raid SFX ----
  public playUiClick(): void {
    this.unlock();
    this.playTone(620, 480, 0.035, 'triangle', 0.12);
  }

  public playGridPickup(): void {
    this.unlock();
    this.playTone(320, 440, 0.05, 'sine', 0.15);
  }

  public playGridDrop(): void {
    this.unlock();
    this.playTone(210, 130, 0.065, 'triangle', 0.22);
  }

  public playRotate(): void {
    this.unlock();
    this.playTone(520, 680, 0.045, 'sine', 0.12);
  }

  public playLootScan(): void {
    this.unlock();
    this.playTone(720, 880, 0.06, 'sine', 0.12);
  }

  public playRareLoot(): void {
    this.unlock();
    const notes = [587.33, 739.99, 880, 1174.66, 1479.98];
    notes.forEach((n, i) => this.playTone(n, n, 0.35, 'sine', 0.22, i * 0.07));
  }

  public playQuestComplete(): void {
    this.unlock();
    const notes = [392, 493.88, 587.33, 783.99, 987.77];
    notes.forEach((n, i) => this.playTone(n, n, 0.38, 'triangle', 0.22, i * 0.08));
  }

  // ---- Gentle Cozy Procedural BGM ----
  private startBgmLoop(): void {
    const hubNotes = [261.63, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66, 392.0];
    const serviceNotes = [329.63, 392.0, 440.0, 523.25, 440.0, 392.0, 329.63, 293.66];
    const raidNotes = [196.0, 233.08, 261.63, 233.08, 196.0, 174.61, 196.0, 220.0];

    this.bgmTimer = window.setInterval(() => {
      if (!this.bgmEnabled || !this.ctx || this.ctx.state !== 'running' || this.bgmVolume <= 0.01) {
        return;
      }
      const seq =
        this.bgmMode === 'service'
          ? serviceNotes
          : this.bgmMode === 'raid'
          ? raidNotes
          : hubNotes;
      const freq = seq[this.bgmStep % seq.length];
      this.bgmStep++;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = this.bgmMode === 'raid' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const vol = 0.065 * this.bgmVolume;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.45);
    }, 520);
  }
}

export const audio = new AudioManager();
