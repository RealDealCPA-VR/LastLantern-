/**
 * Procedural sound for Blackpine Retreat — every sound is synthesised at runtime with the
 * Web Audio API (no samples, no licensing). Audio starts only after a user gesture, never
 * blocks the game, and only plays cues for public events or the player's own actions, so it
 * can never telegraph a secret.
 */

export type AudioScene = 'silent' | 'home' | 'lobby' | 'day' | 'night' | 'dawn' | 'win' | 'loss';
export type Cue =
  | 'chime'
  | 'night'
  | 'dawn'
  | 'removal'
  | 'vote'
  | 'select'
  | 'message'
  | 'tick'
  | 'reveal'
  | 'win'
  | 'loss'
  | 'join'
  | 'thunder'
  | 'error';

interface Volumes {
  master: number;
  ambience: number;
  music: number;
  sfx: number;
  muted: boolean;
}

interface Layer {
  gain: GainNode;
  stop: () => void;
}

const SCENE_CHORDS: Record<Exclude<AudioScene, 'silent'>, number[]> = {
  home: [146.83, 220.0, 261.63, 329.63], // D3 A3 C4 E4 — open, wistful
  lobby: [130.81, 196.0, 246.94, 293.66], // C3 G3 B3 D4
  day: [146.83, 174.61, 220.0, 329.63], // D minor add9
  night: [69.3, 103.83, 138.59, 164.81], // C#2 G#2 C#3 E3 — low, uneasy
  dawn: [174.61, 220.0, 261.63, 329.63], // F maj7
  win: [146.83, 185.0, 220.0, 293.66], // D major
  loss: [61.74, 92.5, 123.47, 130.81], // B1 F#2 B2 C3 — the crushed semitone
};

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private buses!: { ambience: GainNode; music: GainNode; sfx: GainNode };
  private noise!: AudioBuffer;
  private vol: Volumes = { master: 0.8, ambience: 0.7, music: 0.5, sfx: 0.8, muted: false };
  private scene: AudioScene = 'silent';
  private intensity = 0.4;
  private ambient: { rain?: Layer; wind?: Layer; fire?: Layer; lake?: Layer } = {};
  private pad: Layer | null = null;
  private crackleTimer: number | null = null;
  private thunderTimer: number | null = null;
  private lastCue = new Map<Cue, number>();

  get unlocked(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  /** Call from a user gesture. Safe to call repeatedly. */
  unlock(): void {
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor({ latencyHint: 'interactive' });
        this.build();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  private build(): void {
    const ctx = this.ctx!;
    this.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);
    this.buses = { ambience: ctx.createGain(), music: ctx.createGain(), sfx: ctx.createGain() };
    for (const b of Object.values(this.buses)) b.connect(this.master);
    // 3 s of white noise, reused by every noise voice.
    const len = ctx.sampleRate * 3;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.applyVolumes();
    const pending = this.scene;
    this.scene = 'silent';
    this.setScene(pending, this.intensity);
  }

  setVolumes(v: Volumes): void {
    this.vol = v;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.muted ? 0 : this.vol.master, t, 0.08);
    this.buses.ambience.gain.setTargetAtTime(this.vol.ambience * 0.9, t, 0.1);
    this.buses.music.gain.setTargetAtTime(this.vol.music * 0.55, t, 0.1);
    this.buses.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
  }

  private noiseSource(): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.loopStart = Math.random() * 2;
    return src;
  }

  private lfo(freq: number, depth: number, target: AudioParam): OscillatorNode {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = depth;
    osc.connect(g).connect(target);
    osc.start();
    return osc;
  }

  private fadeLayer(layer: Layer | undefined | null, to: number, time = 2.5): void {
    if (!layer || !this.ctx) return;
    layer.gain.gain.cancelScheduledValues(this.ctx.currentTime);
    layer.gain.gain.setTargetAtTime(to, this.ctx.currentTime, time / 3);
  }

  private makeRain(): Layer {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    out.gain.value = 0;
    const src = this.noiseSource();
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 500;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 5200;
    const body = ctx.createGain();
    body.gain.value = 0.32;
    src.connect(hp).connect(lp).connect(body).connect(out);
    // Patter: a narrow band that breathes.
    const src2 = this.noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600;
    bp.Q.value = 0.9;
    const pg = ctx.createGain();
    pg.gain.value = 0.12;
    const l1 = this.lfo(0.13, 0.05, pg.gain);
    src2.connect(bp).connect(pg).connect(out);
    out.connect(this.buses.ambience);
    src.start();
    src2.start();
    return {
      gain: out,
      stop: () => {
        src.stop();
        src2.stop();
        l1.stop();
      },
    };
  }

  private makeWind(): Layer {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    out.gain.value = 0;
    const src = this.noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 520;
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.value = 0.22;
    const l1 = this.lfo(0.061, 260, bp.frequency);
    const l2 = this.lfo(0.093, 0.12, g.gain);
    src.connect(bp).connect(g).connect(out);
    out.connect(this.buses.ambience);
    src.start();
    return {
      gain: out,
      stop: () => {
        src.stop();
        l1.stop();
        l2.stop();
      },
    };
  }

  private makeFire(): Layer {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    out.gain.value = 0;
    const src = this.noiseSource();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 180;
    const g = ctx.createGain();
    g.gain.value = 0.5;
    const l1 = this.lfo(0.4, 0.15, g.gain);
    src.connect(lp).connect(g).connect(out);
    out.connect(this.buses.ambience);
    src.start();
    return {
      gain: out,
      stop: () => {
        src.stop();
        l1.stop();
      },
    };
  }

  private makeLake(): Layer {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    out.gain.value = 0;
    const src = this.noiseSource();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    const g = ctx.createGain();
    g.gain.value = 0.25;
    const l1 = this.lfo(0.21, 0.2, g.gain);
    const l2 = this.lfo(0.05, 120, lp.frequency);
    src.connect(lp).connect(g).connect(out);
    out.connect(this.buses.ambience);
    src.start();
    return {
      gain: out,
      stop: () => {
        src.stop();
        l1.stop();
        l2.stop();
      },
    };
  }

  private makePad(freqs: number[], dark: boolean): Layer {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    out.gain.value = 0;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = dark ? 420 : 900;
    lp.Q.value = 0.6;
    const sweep = this.lfo(0.035, dark ? 160 : 380, lp.frequency);
    const oscs: OscillatorNode[] = [];
    freqs.forEach((f, i) => {
      for (const detune of [-7, 6]) {
        const o = ctx.createOscillator();
        o.type = i === 0 ? 'sine' : 'triangle';
        o.frequency.value = f;
        o.detune.value = detune + (Math.random() * 4 - 2);
        const g = ctx.createGain();
        g.gain.value = (i === 0 ? 0.14 : 0.06) / 2;
        const trem = this.lfo(0.05 + i * 0.023, g.gain.value * 0.6, g.gain);
        oscs.push(o, trem);
        o.connect(g).connect(lp);
        o.start();
      }
    });
    lp.connect(out).connect(this.buses.music);
    return {
      gain: out,
      stop: () => {
        sweep.stop();
        for (const o of oscs) o.stop();
      },
    };
  }

  setScene(scene: AudioScene, intensity = this.intensity): void {
    this.intensity = Math.max(0, Math.min(1, intensity));
    if (!this.ctx) {
      this.scene = scene;
      return;
    }
    const changed = scene !== this.scene;
    this.scene = scene;
    const a = this.ambient;
    a.rain ??= this.makeRain();
    a.wind ??= this.makeWind();
    a.fire ??= this.makeFire();
    a.lake ??= this.makeLake();
    const storm = 0.35 + this.intensity * 0.65;
    const lvl = {
      silent: { rain: 0, wind: 0, fire: 0, lake: 0 },
      home: { rain: 0.55, wind: 0.35, fire: 0, lake: 0.7 },
      lobby: { rain: 0.5, wind: 0.3, fire: 0.1, lake: 0.75 },
      day: { rain: 0.45 * storm, wind: 0.25, fire: 0.85, lake: 0 },
      night: { rain: 0.9 * storm, wind: 0.75 * storm, fire: 0.1, lake: 0.15 },
      dawn: { rain: 0.2, wind: 0.4, fire: 0.2, lake: 0.3 },
      win: { rain: 0.1, wind: 0.25, fire: 0, lake: 0.4 },
      loss: { rain: 0.6, wind: 0.7, fire: 0, lake: 0.2 },
    }[scene];
    this.fadeLayer(a.rain, lvl.rain);
    this.fadeLayer(a.wind, lvl.wind);
    this.fadeLayer(a.fire, lvl.fire);
    this.fadeLayer(a.lake, lvl.lake);
    this.setCrackle(lvl.fire > 0.3);
    this.setThunder(scene === 'night' || scene === 'day' || scene === 'loss');
    if (changed) {
      const old = this.pad;
      if (old) {
        this.fadeLayer(old, 0, 2.5);
        setTimeout(() => old.stop(), 4000);
      }
      this.pad = null;
      if (scene !== 'silent') {
        this.pad = this.makePad(SCENE_CHORDS[scene], scene === 'night' || scene === 'loss');
        this.fadeLayer(this.pad, scene === 'night' ? 0.9 : 0.7, 3);
      }
    }
  }

  private setCrackle(on: boolean): void {
    if (on && this.crackleTimer === null) {
      const fire = () => {
        if (!this.ctx) return;
        const n = 1 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) this.burst(this.buses.ambience, 1400 + Math.random() * 3000, 0.008 + Math.random() * 0.03, 0.05 + Math.random() * 0.12, i * 0.03);
        this.crackleTimer = window.setTimeout(fire, 90 + Math.random() * 420);
      };
      fire();
    } else if (!on && this.crackleTimer !== null) {
      clearTimeout(this.crackleTimer);
      this.crackleTimer = null;
    }
  }

  private setThunder(on: boolean): void {
    if (on && this.thunderTimer === null) {
      const roll = () => {
        if (Math.random() < 0.25 + this.intensity * 0.5) this.thunder(0.25 + Math.random() * 0.4);
        this.thunderTimer = window.setTimeout(roll, (22 - this.intensity * 12) * 1000 * (0.6 + Math.random()));
      };
      this.thunderTimer = window.setTimeout(roll, 6000);
    } else if (!on && this.thunderTimer !== null) {
      clearTimeout(this.thunderTimer);
      this.thunderTimer = null;
    }
  }

  /** Short filtered noise burst. */
  private burst(dest: AudioNode, freq: number, dur: number, gain: number, delay = 0, type: BiquadFilterType = 'highpass'): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * 2, dur + 0.05);
  }

  private tone(freq: number, dur: number, gain: number, opts: { type?: OscillatorType; delay?: number; to?: number; attack?: number; dest?: AudioNode } = {}): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + (opts.delay ?? 0);
    const o = ctx.createOscillator();
    o.type = opts.type ?? 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + (opts.attack ?? 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(opts.dest ?? this.buses.sfx);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private bell(freq: number, gain: number, delay = 0, dur = 2.4): void {
    const partials = [1, 2.76, 5.4, 8.93];
    partials.forEach((p, i) => this.tone(freq * p, dur / (1 + i * 0.7), gain / (1 + i * 1.6), { delay }));
  }

  thunder(strength = 0.5): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.exponentialRampToValueAtTime(90, t + 3.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.5 * strength, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 4.2);
    src.connect(lp).connect(g).connect(this.buses.ambience);
    src.start(t, Math.random(), 4.5);
  }

  cue(name: Cue): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = performance.now();
    const last = this.lastCue.get(name) ?? 0;
    if (now - last < (name === 'message' ? 140 : 60)) return;
    this.lastCue.set(name, now);
    switch (name) {
      case 'chime':
        this.bell(659.25, 0.18);
        break;
      case 'select':
        this.tone(880, 0.08, 0.06, { type: 'triangle' });
        break;
      case 'vote':
        this.tone(320, 0.09, 0.22, { type: 'triangle', to: 180 });
        this.burst(this.buses.sfx, 2200, 0.03, 0.12, 0, 'bandpass');
        break;
      case 'message':
        this.tone(1180, 0.07, 0.035, { to: 920 });
        break;
      case 'tick':
        this.tone(55, 0.16, 0.35, { to: 40 });
        this.tone(52, 0.14, 0.22, { delay: 0.18, to: 38 });
        break;
      case 'night':
        this.tone(55, 3.2, 0.32, { attack: 0.8, to: 41 });
        this.burst(this.buses.sfx, 600, 2.2, 0.12, 0, 'lowpass');
        this.bell(220, 0.16, 0.2, 3.5);
        break;
      case 'dawn':
        [349.23, 440, 523.25, 659.25].forEach((f, i) => this.tone(f, 2.6, 0.06, { delay: i * 0.18, attack: 0.4 }));
        this.burst(this.buses.sfx, 3000, 1.8, 0.05, 0, 'bandpass');
        break;
      case 'removal':
        this.tone(70, 1.8, 0.55, { to: 32 });
        this.burst(this.buses.sfx, 300, 1.2, 0.25, 0, 'lowpass');
        this.bell(146.83, 0.1, 0.35, 3);
        break;
      case 'reveal':
        this.bell(392, 0.12, 0, 3);
        this.bell(587.33, 0.08, 0.25, 3);
        this.tone(98, 2.5, 0.2, { attack: 0.6 });
        break;
      case 'win':
        [293.66, 369.99, 440, 587.33].forEach((f, i) => this.bell(f, 0.12, i * 0.22, 3.2));
        break;
      case 'loss':
        [246.94, 233.08, 185, 123.47].forEach((f, i) => this.tone(f, 2.2, 0.12, { type: 'triangle', delay: i * 0.35, attack: 0.1 }));
        this.tone(49, 3.5, 0.35, { delay: 1, attack: 0.4 });
        break;
      case 'join':
        this.tone(523.25, 0.25, 0.06, { type: 'triangle' });
        this.tone(783.99, 0.3, 0.05, { type: 'triangle', delay: 0.08 });
        break;
      case 'thunder':
        this.thunder(0.7);
        break;
      case 'error':
        this.tone(196, 0.18, 0.12, { type: 'square', to: 150 });
        break;
    }
  }
}

export const audio = new AudioEngine();
export function sfx(c: Cue): void {
  audio.cue(c);
}
