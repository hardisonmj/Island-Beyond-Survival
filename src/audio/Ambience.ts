// Procedural ambience with Web Audio: surf that swells near the shore, wind, a muffled
// underwater bed, and a crackle near campfires. No audio files yet — Phase 2/7 adds recorded
// spatial sound (birds, insects, waterfalls, footsteps). Starts only after a user gesture.

export class Ambience {
  private ctx: AudioContext | null = null;
  private surf!: GainNode; private wind!: GainNode; private under!: GainNode; private fire!: GainNode; private master!: GainNode;
  private surfFilter!: BiquadFilterNode;
  volume = 0.7;

  start(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
    } catch { return; }
    const ctx = this.ctx;
    const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const d = noise.getChannelData(0);
    let b = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = 0.985 * b + 0.015 * w; d[i] = b * 6 + w * 0.08; }
    const src = (rate = 1) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; s.start(); return s; };
    this.master = ctx.createGain(); this.master.gain.value = this.volume; this.master.connect(ctx.destination);
    const chain = (rate: number, type: BiquadFilterType, freq: number) => {
      const g = ctx.createGain(); g.gain.value = 0;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
      src(rate).connect(f); f.connect(g); g.connect(this.master);
      return [g, f] as const;
    };
    [this.surf, this.surfFilter] = chain(1, 'lowpass', 900);
    [this.wind] = chain(0.6, 'bandpass', 500);
    [this.under] = chain(0.4, 'lowpass', 220);
    [this.fire] = chain(2.5, 'highpass', 2500);
  }

  update(t: number, ctx: { shoreDist: number; underwater: boolean; altitude: number; nearFire: boolean; daylight: number }): void {
    if (!this.ctx) return;
    this.master.gain.value = this.volume;
    const wave = 0.65 + 0.35 * Math.sin(t * 0.55) * Math.sin(t * 0.21 + 1);
    const near = Math.max(0, 1 - ctx.shoreDist / 140);
    const set = (g: GainNode, v: number) => g.gain.setTargetAtTime(v, this.ctx!.currentTime, 0.25);
    set(this.surf, ctx.underwater ? 0 : 0.5 * near * wave + 0.04);
    this.surfFilter.frequency.value = 500 + 900 * wave;
    set(this.wind, ctx.underwater ? 0 : 0.05 + Math.min(0.2, ctx.altitude / 200));
    set(this.under, ctx.underwater ? 0.6 : 0);
    set(this.fire, ctx.nearFire ? 0.05 * (0.5 + Math.random()) : 0);
  }

  suspend(): void { void this.ctx?.suspend(); }
  resume(): void { void this.ctx?.resume(); }
}
