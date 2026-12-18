class SoundEngine {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  _ensureCtx() {
    if (!this.enabled) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _tone(freq, duration = 0.08, type = 'sine', gainVal = 0.08, endFreq = null) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playSnap() {
    this._tone(520, 0.07, 'triangle', 0.11, 780);
  }

  playFall() {
    this._tone(320, 0.24, 'sawtooth', 0.09, 110);
  }

  playStep() {
    this._tone(620, 0.06, 'sine', 0.07, 680);
  }

  playPop() {
    this._tone(440, 0.05, 'sine', 0.06, 540);
  }

  playSuccess() {
    this._tone(523.25, 0.09, 'triangle', 0.09);
    setTimeout(() => this._tone(659.25, 0.09, 'triangle', 0.09), 75);
    setTimeout(() => this._tone(783.99, 0.16, 'triangle', 0.1), 150);
  }
}

export const soundEngine = new SoundEngine();
