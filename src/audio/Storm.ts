// The storm in the prologue (story scene 1.1, C1-11), synthesised: rain and gale beds, thunder, working timber, breaking
// hull and the plunge into the sea. No downloads. Chapter 2's first shower and chapter 3's squall can reuse the beds.
// Lives on Ambience's audio context; everything it starts is stopped and released by stop().

export interface StormStats { on: boolean; thunder: number; creaks: number; crash: number; plunge: number }

export class Storm {
  readonly stats: StormStats = { on: false, thunder: 0, creaks: 0, crash: 0, plunge: 0 };
  private bus: GainNode | null = null;
  private beds: AudioBufferSourceNode[] = [];
  private gust: GainNode | null = null;
  private nextCreak = 0;

  constructor(private ctx: AudioContext, private out: AudioNode, private brown: AudioBuffer, private white: AudioBuffer) {}

  /** `gentle` (Family) keeps thunder far away, rain softer and leaves out the splintering hull. */
  start(gentle: boolean): void {
    this.stop(0);
    const { ctx } = this, now = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0, now);
    bus.gain.linearRampToValueAtTime(gentle ? 0.6 : 1, now + 1.2);
    bus.connect(this.out);
    this.bus = bus;
    const bed = (buf: AudioBuffer, rate: number, type: BiquadFilterType, freq: number, q: number, gain: number): GainNode => {
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = gain;
      s.connect(f); f.connect(g); g.connect(bus); s.start();
      this.beds.push(s);
      return g;
    };
    bed(this.white, 0.9, 'highpass', 2600, 0.5, 0.05);        // rain on canvas and deck
    bed(this.white, 0.5, 'bandpass', 900, 0.6, 0.05);         // rain on the sea
    bed(this.brown, 0.8, 'lowpass', 420, 0.7, 0.55);          // hard surf
    this.gust = bed(this.brown, 1.4, 'bandpass', 620, 2.2, 0.3); // wind in the rigging
    this.nextCreak = now + 0.8;
    this.stats.on = true;
  }

  /** Called each frame while the storm plays: gusts rise and fall, and the timbers work. */
  update(): void {
    if (!this.bus || !this.gust) return;
    const t = this.ctx.currentTime;
    this.gust.gain.setTargetAtTime(0.22 + 0.2 * Math.sin(t * 0.9) * Math.sin(t * 0.37 + 1), t, 0.3);
    if (t >= this.nextCreak) { this.creak(t); this.nextCreak = t + 1.3 + Math.random() * 1.6; }
  }

  /** `near` 0 (far rumble) … 1 (overhead crack). */
  thunder(near: number): void {
    if (!this.bus) return;
    this.stats.thunder++;
    const at = this.ctx.currentTime + (1 - near) * 0.9;
    if (near > 0.6) this.burst(this.white, at, 'bandpass', 1500, 0.6, 0.35 * near, 0.35);
    for (let i = 0; i < 4; i++) this.burst(this.brown, at + i * (0.22 + Math.random() * 0.25), 'lowpass', 170 - i * 22, 0.8, (0.35 + 0.6 * near) * (1 - i * 0.18), 1.5 + i * 0.5);
  }

  /** The hull opens on the reef: a deep blow, then splintering planks. */
  crash(): void {
    if (!this.bus) return;
    this.stats.crash++;
    const t = this.ctx.currentTime;
    this.tone(t, 70, 32, 0.9, 0.6);
    this.burst(this.brown, t, 'lowpass', 300, 0.8, 1, 1);
    for (let i = 0; i < 9; i++) this.burst(this.white, t + 0.06 + Math.random() * 0.9, 'bandpass', 700 + Math.random() * 1800, 3, 0.3, 0.05 + Math.random() * 0.08);
  }

  /** Under the water: the storm goes dull and far away, with bubbles. */
  plunge(): void {
    if (!this.bus) return;
    this.stats.plunge++;
    const t = this.ctx.currentTime;
    this.burst(this.white, t, 'bandpass', 700, 0.6, 0.5, 0.7);
    this.bus.gain.cancelScheduledValues(t);
    this.bus.gain.setTargetAtTime(0.12, t + 0.1, 0.15);
    for (let i = 0; i < 14; i++) { const f = 240 + Math.random() * 420; this.tone(t + 0.25 + Math.random() * 1.3, f, f * 1.7, 0.09, 0.05, this.out); }
  }

  stop(fade = 1): void {
    const bus = this.bus;
    this.stats.on = false;
    if (!bus) return;
    const t = this.ctx.currentTime;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setTargetAtTime(0, t, Math.max(0.01, fade / 4));
    const last = this.beds[this.beds.length - 1];
    if (last) last.onended = () => bus.disconnect();
    for (const s of this.beds) s.stop(t + fade + 0.05);
    this.beds = []; this.bus = this.gust = null;
  }

  private creak(at: number): void {
    this.stats.creaks++;
    // stick-slip: a slow run of ticks through a woody resonance
    const f = 190 + Math.random() * 190, n = 9 + Math.floor(Math.random() * 8);
    let t = at;
    for (let i = 0; i < n; i++) { this.burst(this.white, t, 'bandpass', f * (1 + i * 0.02), 14, 0.5, 0.05); t += 0.035 + 0.03 * Math.sin((i / n) * Math.PI) + Math.random() * 0.012; }
  }

  private burst(buf: AudioBuffer, at: number, type: BiquadFilterType, freq: number, q: number, peak: number, len: number): void {
    const { ctx } = this;
    const s = ctx.createBufferSource(); s.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(peak, at + Math.min(0.03, len * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0005, at + len);
    s.connect(f); f.connect(g); g.connect(this.bus!);
    s.start(at, Math.random() * Math.max(0, buf.duration - len - 0.1)); s.stop(at + len + 0.05);
  }

  private tone(at: number, f0: number, f1: number, len: number, peak: number, out: AudioNode = this.bus!): void {
    const { ctx } = this;
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + len * 0.15); g.gain.exponentialRampToValueAtTime(0.0005, at + len);
    o.connect(g); g.connect(out); o.start(at); o.stop(at + len + 0.02);
  }
}
