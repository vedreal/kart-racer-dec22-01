// All sound is synthesised with WebAudio: a puttering engine, a breezy
// marimba-and-bass loop, and one-shot effects. No audio files anywhere.

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
const MELODY = [4, -1, 5, 4, 2, -1, 4, -1, 7, -1, 5, 4, 2, 1, 2, -1,
  4, -1, 5, 4, 2, -1, 4, -1, 5, 7, 9, 7, 5, 4, 2, -1];
const BASS = [0, -1, -1, 0, -1, -1, 7, -1, 5, -1, -1, 5, -1, -1, 4, -1,
  0, -1, -1, 0, -1, -1, 7, -1, 9, -1, 7, -1, 5, -1, 4, -1];

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.step = 0;
    this.nextNote = 0;
    this.engineOsc = null;
    this.engineGain = null;
  }

  ensure() {
    if (this.ctx || typeof window === 'undefined' || !window.AudioContext) return;
    try {
      this.ctx = new window.AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      this.master.connect(this.ctx.destination);
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 420;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(this.engineFilter).connect(this.engineGain).connect(this.master);
      this.engineOsc.start();
      this.nextNote = this.ctx.currentTime + 0.1;
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.55;
    return this.muted;
  }

  tone(freq, dur, type, volume, slideTo) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(volume || 0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur, volume, filterFreq) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq || 900;
    const gain = this.ctx.createGain();
    gain.gain.value = volume || 0.12;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t);
  }

  /** Named effects the race events map onto. */
  play(name) {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    switch (name) {
      case 'count': this.tone(440, 0.16, 'square', 0.1); break;
      case 'go': this.tone(880, 0.42, 'square', 0.13); break;
      case 'itemBox': this.tone(660, 0.12, 'triangle', 0.14, 990); break;
      case 'itemReady': this.tone(784, 0.14, 'triangle', 0.14); this.tone(1175, 0.2, 'triangle', 0.1); break;
      case 'pepper': case 'boostPad': case 'driftBoost':
        this.noise(0.4, 0.16, 1400); this.tone(220, 0.4, 'sawtooth', 0.06, 660); break;
      case 'firefly': this.tone(1320, 0.3, 'sine', 0.1, 1980); break;
      case 'bubble': this.tone(520, 0.25, 'sine', 0.12, 780); break;
      case 'kelp': this.tone(300, 0.2, 'triangle', 0.1, 180); break;
      case 'crown': [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.24, 'triangle', 0.12), i * 70)); break;
      case 'gale': this.noise(0.7, 0.14, 600); break;
      case 'hit': this.noise(0.25, 0.2, 500); this.tone(160, 0.3, 'square', 0.1, 70); break;
      case 'blocked': this.tone(980, 0.18, 'sine', 0.13, 1240); break;
      case 'bump': this.noise(0.12, 0.14, 350); break;
      case 'lap': this.tone(659, 0.16, 'triangle', 0.13); this.tone(988, 0.24, 'triangle', 0.11); break;
      case 'finish': [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => this.tone(f, 0.34, 'triangle', 0.13), i * 110)); break;
      case 'click': this.tone(740, 0.07, 'triangle', 0.09); break;
      default: break;
    }
  }

  /** Engine pitch follows speed; the music loop ticks along underneath. */
  update(speedRatio, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.engineGain) {
      const target = racing ? 0.028 + Math.abs(speedRatio) * 0.035 : 0;
      this.engineGain.gain.setTargetAtTime(target, t, 0.08);
      this.engineOsc.frequency.setTargetAtTime(58 + Math.abs(speedRatio) * 165, t, 0.06);
      this.engineFilter.frequency.setTargetAtTime(320 + Math.abs(speedRatio) * 900, t, 0.08);
    }
    if (t < this.nextNote) return;
    const stepDur = 60 / 132 / 2;
    while (this.nextNote < t + 0.12) {
      const i = this.step % MELODY.length;
      const when = Math.max(0, this.nextNote - t);
      const note = MELODY[i];
      if (note >= 0) {
        const semis = SCALE[note % SCALE.length] + 12 * Math.floor(note / SCALE.length);
        setTimeout(() => this.tone(440 * Math.pow(2, semis / 12), 0.22, 'triangle', 0.055), when * 1000);
      }
      const bass = BASS[i];
      if (bass >= 0) {
        setTimeout(() => this.tone(110 * Math.pow(2, bass / 12), 0.3, 'sine', 0.09), when * 1000);
      }
      if (i % 4 === 2) setTimeout(() => this.noise(0.05, 0.025, 6000), when * 1000);
      this.step += 1;
      this.nextNote += stepDur;
    }
  }
}
