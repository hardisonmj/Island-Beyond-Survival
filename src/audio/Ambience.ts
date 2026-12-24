// Procedural island soundscape with Web Audio. Everything is synthesised at run time (0 KB of audio files):
//  • beds:   surf that swells near the shore, wind with altitude, a muffled underwater bed, campfire crackle,
//            Kahu Creek babbling near the water, an insect drone at dusk and night (louder under the canopy)
//  • events: bird calls by day (more under the canopy), cricket chirps at night, footsteps by surface
// Recorded CC0 loops can replace or layer on top later (MIC-100); the interface stays the same.
// The context starts only after a user gesture (browser rule).

import { Storm } from './Storm';

export type Surface = 'sand' | 'soil' | 'rock' | 'water';

export interface AmbienceContext {
  shoreDist: number;
  underwater: boolean;
  altitude: number;
  nearFire: boolean;
  /** 0 night … 1 day */
  daylight: number;
  /** 0 open beach … 1 deep jungle */
  canopy: number;
  /** metres to the creek centreline */
  creekDist: number;
}

export interface AmbienceStats {
  started: boolean;
  birds: number;
  crickets: number;
  steps: Record<Surface, number>;
  layers: { surf: number; wind: number; creek: number; insects: number };
}

export class Ambience {
  private ctx: AudioContext | null = null;
  private surf!: GainNode; private wind!: GainNode; private under!: GainNode; private fire!: GainNode; private master!: GainNode;
  private creek!: GainNode; private insects!: GainNode;
  private surfFilter!: BiquadFilterNode; private creekFilter!: BiquadFilterNode;
  private white!: AudioBuffer;
  private nextBird = 0;
  private nextCricket = 0;
  private target = { surf: 0, wind: 0, creek: 0, insects: 0 };
  private counts = { birds: 0, crickets: 0, steps: { sand: 0, soil: 0, rock: 0, water: 0 } as Record<Surface, number> };
  /** The prologue's storm; null until the audio context exists. */
  storm: Storm | null = null;
  volume = 0.7;

  start(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
    } catch { return; }
    const ctx = this.ctx;
    // brown-ish noise for beds, white noise for crisp transients (footsteps, splashes)
    const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const d = noise.getChannelData(0);
    let b = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = 0.985 * b + 0.015 * w; d[i] = b * 6 + w * 0.08; }
    this.white = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const wd = this.white.getChannelData(0);
    for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;

    const src = (buf: AudioBuffer, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(); return s; };
    this.master = ctx.createGain(); this.master.gain.value = this.volume; this.master.connect(ctx.destination);
    const chain = (buf: AudioBuffer, rate: number, type: BiquadFilterType, freq: number, q = 1) => {
      const g = ctx.createGain(); g.gain.value = 0;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      src(buf, rate).connect(f); f.connect(g); g.connect(this.master);
      return [g, f] as const;
    };
    [this.surf, this.surfFilter] = chain(noise, 1, 'lowpass', 900);
    [this.wind] = chain(noise, 0.6, 'bandpass', 500);
    [this.under] = chain(noise, 0.4, 'lowpass', 220);
    [this.fire] = chain(noise, 2.5, 'highpass', 2500);
    [this.creek, this.creekFilter] = chain(this.white, 0.9, 'bandpass', 1100, 0.9);

    // insect drone: narrow band of white noise, amplitude-modulated at ~38 Hz like a cicada chorus
    const [ins] = chain(this.white, 1, 'bandpass', 4700, 7);
    const am = ctx.createGain(); am.gain.value = 0.55;
    ins.disconnect(); ins.connect(am); am.connect(this.master);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 38;
    const depth = ctx.createGain(); depth.gain.value = 0.45;
    lfo.connect(depth); depth.connect(am.gain); lfo.start();
    this.insects = ins;
    this.storm = new Storm(ctx, this.master, noise, this.white);
  }

  update(t: number, c: AmbienceContext): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.value = this.volume;
    const wave = 0.65 + 0.35 * Math.sin(t * 0.55) * Math.sin(t * 0.21 + 1);
    const near = Math.max(0, 1 - c.shoreDist / 140);
    const night = 1 - c.daylight;
    const dry = c.underwater ? 0 : 1;
    const set = (g: GainNode, v: number) => g.gain.setTargetAtTime(v, now, 0.25);

    this.target.surf = dry * (0.5 * near * wave + 0.04);
    this.target.wind = dry * (0.05 + Math.min(0.2, c.altitude / 200)) * (1 - 0.6 * c.canopy);
    const creekNear = Math.max(0, 1 - c.creekDist / 45);
    this.target.creek = dry * 0.32 * creekNear * creekNear;
    this.target.insects = dry * 0.11 * Math.max(0, night - 0.15) * (0.35 + 0.65 * c.canopy);

    set(this.surf, this.target.surf);
    this.surfFilter.frequency.value = 500 + 900 * wave;
    set(this.wind, this.target.wind);
    set(this.under, c.underwater ? 0.6 : 0);
    set(this.fire, c.nearFire ? 0.05 * (0.5 + Math.random()) : 0);
    set(this.creek, this.target.creek);
    // babble: the creek's band wanders like water over stones
    this.creekFilter.frequency.setTargetAtTime(900 + 700 * Math.sin(t * 3.1) * Math.sin(t * 1.7 + 2), now, 0.08);
    set(this.insects, this.target.insects);

    if (c.underwater) return;
    // bird calls by day: a few per minute on the beach, many under the canopy
    const birdRate = c.daylight * (0.08 + 0.42 * c.canopy); // calls per second
    if (birdRate > 0.01) {
      if (this.nextBird === 0) this.nextBird = now + 0.4 + Math.random() * 1.2; // first call soon after arriving
      else if (now >= this.nextBird) {
        this.bird(now + Math.random() * 0.2);
        this.nextBird = now + (0.5 + Math.random()) / birdRate;
      }
    } else this.nextBird = 0;
    // crickets at night
    const cricketRate = Math.max(0, night - 0.3) * (0.6 + 1.4 * (1 - c.canopy * 0.4));
    if (cricketRate > 0.01) {
      if (this.nextCricket === 0) this.nextCricket = now + 0.3 + Math.random() * 0.8;
      else if (now >= this.nextCricket) {
        this.cricket(now + Math.random() * 0.1);
        this.nextCricket = now + (0.4 + Math.random() * 0.8) / cricketRate;
      }
    } else this.nextCricket = 0;
  }

  /** One footstep (or swim stroke on water). `loud` 0..1 scales with speed. */
  footstep(surface: Surface, loud = 0.6): void {
    this.counts.steps[surface]++;
    if (!this.ctx) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const burst = (type: BiquadFilterType, freq: number, q: number, gain: number, decay: number, at = now, rate = 0.8 + Math.random() * 0.4) => {
      const s = ctx.createBufferSource(); s.buffer = this.white; s.playbackRate.value = rate;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(gain * loud, at + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0005, at + decay);
      s.connect(f); f.connect(g); g.connect(this.master);
      s.start(at, Math.random() * 0.8, decay + 0.05);
    };
    switch (surface) {
      case 'sand': burst('lowpass', 1300, 0.7, 0.22, 0.16); break;
      case 'soil': burst('lowpass', 650, 0.9, 0.3, 0.1); this.thud(now, 85, 0.12 * loud); break;
      case 'rock': burst('highpass', 1900, 1.2, 0.2, 0.05); burst('bandpass', 3200, 2, 0.08, 0.03, now + 0.012); break;
      case 'water': burst('bandpass', 1000, 0.7, 0.24, 0.28); burst('bandpass', 2200, 1, 0.12, 0.2, now + 0.06); break;
    }
  }

  stats(): AmbienceStats {
    return {
      started: !!this.ctx,
      birds: this.counts.birds,
      crickets: this.counts.crickets,
      steps: { ...this.counts.steps },
      layers: { ...this.target },
    };
  }

  suspend(): void { void this.ctx?.suspend(); }
  resume(): void { void this.ctx?.resume(); }

  private panned(): AudioNode {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner(); p.pan.value = Math.random() * 1.6 - 0.8;
      g.connect(p); p.connect(this.master);
    } else g.connect(this.master);
    g.gain.value = 0.35 + Math.random() * 0.65; // near or far bird
    return g;
  }

  private tone(out: AudioNode, at: number, f0: number, f1: number, len: number, peak: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f0, at);
    o.frequency.exponentialRampToValueAtTime(f1, at + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(peak, at + Math.min(0.012, len * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0005, at + len);
    o.connect(g); g.connect(out);
    o.start(at); o.stop(at + len + 0.02);
  }

  private bird(at: number): void {
    this.counts.birds++;
    const out = this.panned();
    const kind = Math.random();
    if (kind < 0.45) {
      // whistler: 2–4 rising-then-falling notes
      const base = 2000 + Math.random() * 1400, n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) this.tone(out, at + i * 0.19, base * (1 + 0.08 * i), base * (1.35 - 0.05 * i), 0.13, 0.05);
    } else if (kind < 0.8) {
      // trill: a quick run of short high notes
      const base = 3600 + Math.random() * 1200, n = 6 + Math.floor(Math.random() * 6);
      for (let i = 0; i < n; i++) this.tone(out, at + i * 0.065, base, base * 0.92, 0.04, 0.035);
    } else {
      // dove-like coo: low and soft
      const base = 520 + Math.random() * 120;
      this.tone(out, at, base, base * 0.9, 0.35, 0.05);
      this.tone(out, at + 0.5, base * 1.05, base * 0.85, 0.5, 0.045);
    }
  }

  private cricket(at: number): void {
    this.counts.crickets++;
    const out = this.panned();
    const f = 4200 + Math.random() * 600;
    for (let i = 0; i < 3; i++) this.tone(out, at + i * 0.05, f, f, 0.022, 0.03);
  }

  private thud(at: number, f: number, peak: number): void {
    this.tone(this.master, at, f, f * 0.6, 0.09, peak);
  }
}
