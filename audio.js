(function (root) {
  'use strict';

  // 8-bit ペンタトニック音響シンセ（デフォルトOFF・ワンタップでON）
  const SCALE_HZ = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];

  class PixelAudio {
    constructor() {
      this.enabled = false;
      this.ctx = null;
      this.lastStepAt = 0;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return this.ctx;
    }

    toggle() {
      this.enabled = !this.enabled;
      if (this.enabled) {
        this.ensureContext();
        this.playClick(660, 0.04);
      }
      return this.enabled;
    }

    playClick(freq = 520, duration = 0.03) {
      if (!this.enabled) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.005);
    }

    playStep({ births, deaths, population, totalCells }) {
      if (!this.enabled) return;
      if (births === 0 && deaths === 0) return;

      const perfNow = performance.now();
      if (perfNow - this.lastStepAt < 48) return;
      this.lastStepAt = perfNow;

      const ctx = this.ensureContext();
      if (!ctx) return;

      const density = totalCells > 0 ? population / totalCells : 0;
      const idx = Math.min(
        SCALE_HZ.length - 1,
        Math.floor(((births * 3 + population) % 29) / 29 * SCALE_HZ.length)
      );
      const freq = SCALE_HZ[idx] * (density > 0.25 ? 1.0 : 1.0);

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = births >= deaths ? 'triangle' : 'square';
      osc.frequency.setValueAtTime(freq, now);

      const vol = Math.min(0.045, 0.012 + Math.min(1, births / 40) * 0.025);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.055);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    }
  }

  root.PixelAudio = PixelAudio;
})(typeof self !== 'undefined' ? self : this);
