// The map: a paper chart drawn from the real terrain (World), so it cannot disagree with the island.
// Only cells the player has been near are painted; the rest stays blank paper. Nothing runs while it is closed.

import type { Game } from '../core/Game';
import { CELL } from '../gameplay/Explored';
import { ELDER_LANDMARKS, FOOTPRINTS, LANDMARKS, PALM_LANDMARKS, SECTOR, SECTORS } from '../world/WorldData';

/** Metres per painted pixel, and painted pixels per cell. */
const STEP = 2, N = CELL / STEP;
const X0 = Math.min(...SECTORS.map((d) => d.ox)) - SECTOR.half, X1 = Math.max(...SECTORS.map((d) => d.ox)) + SECTOR.half;
const Z0 = Math.min(...SECTORS.map((d) => d.oz)) - SECTOR.half, Z1 = Math.max(...SECTORS.map((d) => d.oz)) + SECTOR.half;
const CX = (X1 - X0) / CELL, CZ = (Z1 - Z0) / CELL;
const PLACES = [...LANDMARKS, ...PALM_LANDMARKS, ...ELDER_LANDMARKS];
/** Known from the first morning: where you woke, and the wreck you can see from there. */
const KNOWN = ['crash-camp', 'wreck'];
const PAPER = '#e9dcbd', INK = '#4a3826';
/** Screen pixels per metre. */
const ZOOM = { min: 0.15, start: 0.6, max: 2.5 };
/** Longest time one frame may spend painting terrain (ms). */
const PAINT_MS = 8;

type RGB = readonly [number, number, number];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const SHALLOW: RGB = [172, 208, 196], DEEP: RGB = [104, 156, 164], SAND: RGB = [240, 224, 180], PALMS: RGB = [198, 203, 144];
const FOREST: RGB = [142, 172, 116], HIGH: RGB = [178, 186, 140], ROCK: RGB = [160, 152, 140], CREEK: RGB = [92, 150, 166], LINE: RGB = [74, 56, 38];

const canvas = (w: number, h: number): HTMLCanvasElement => Object.assign(document.createElement('canvas'), { width: w, height: h });

export class MapView {
  private readonly land = canvas(CX * N, CZ * N);
  /** Blank paper over what is not explored, one pixel per cell; scaled up smoothly it gives soft edges. */
  private readonly veil = canvas(CX, CZ);
  private readonly painted = new Uint8Array(CX * CZ);
  private readonly tile = new ImageData(N, N);
  private readonly heights = new Float32Array((N + 1) * (N + 1));
  private todo: number[] = [];
  private view: HTMLCanvasElement | null = null;
  private x = 0;
  private z = 0;
  private scale = ZOOM.start;
  private frame = 0;
  private readonly fingers = new Map<number, { x: number; y: number }>();
  /** Names on the map now (read by tests). */
  names: string[] = [];

  constructor(private readonly game: Game) {}

  get isOpen(): boolean { return !!this.view?.isConnected; }
  get status(): { open: boolean; x: number; z: number; scale: number; names: string[]; painting: number } {
    return { open: this.isOpen, x: this.x, z: this.z, scale: this.scale, names: this.names, painting: this.todo.length };
  }

  /** Shows the map in `view`, centred on the player. */
  open(view: HTMLCanvasElement): void {
    this.view = view;
    this.fingers.clear();
    this.scale = ZOOM.start;
    this.bindTouch(view);
    new ResizeObserver(() => this.redraw()).observe(view);
    this.survey();
    this.centre();
  }

  centre(): void { this.x = this.game.player.pos.x; this.z = this.game.player.pos.z; this.redraw(); }

  zoom(by: number): void { this.scale = Math.min(ZOOM.max, Math.max(ZOOM.min, this.scale * by)); this.redraw(); }

  /** One finger drags, two pinch. The point under the fingers stays under them. */
  private bindTouch(el: HTMLCanvasElement): void {
    const grip = () => {
      const p = [...this.fingers.values()], a = p[0], b = p[1] ?? a;
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, spread: Math.hypot(a.x - b.x, a.y - b.y) };
    };
    el.addEventListener('pointerdown', (e) => {
      try { el.setPointerCapture(e.pointerId); } catch { /* the finger already lifted */ }
      if (this.fingers.size < 2) this.fingers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    });
    el.addEventListener('pointermove', (e) => {
      const f = this.fingers.get(e.pointerId);
      if (!f) return;
      const was = grip();
      f.x = e.offsetX; f.y = e.offsetY;
      const now = grip(), mx = el.clientWidth / 2, my = el.clientHeight / 2;
      const wx = this.x + (was.x - mx) / this.scale, wz = this.z + (was.y - my) / this.scale;
      if (was.spread > 0 && now.spread > 0) this.zoom(now.spread / was.spread);
      this.x = wx - (now.x - mx) / this.scale; this.z = wz - (now.y - my) / this.scale;
      this.redraw();
    });
    const lift = (e: PointerEvent) => { this.fingers.delete(e.pointerId); };
    el.addEventListener('pointerup', lift);
    el.addEventListener('pointercancel', lift);
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  }

  /** Works out what to show: lays the veil and lists the cells still to paint, nearest to the player first. */
  private survey(): void {
    const g = this.veil.getContext('2d')!, seen = new Uint8Array(CX * CZ);
    for (let i = 0; i < seen.length; i++) {
      const cx = i % CX, cz = Math.floor(i / CX);
      if (this.game.explored.has(X0 + (cx + 0.5) * CELL, Z0 + (cz + 0.5) * CELL)) seen[i] = 1;
    }
    // each cell's cover comes from its neighbours as well, which rounds the edge instead of showing squares
    g.clearRect(0, 0, CX, CZ);
    g.fillStyle = PAPER;
    const blank = (x: number, z: number) => (x < 0 || z < 0 || x >= CX || z >= CZ || !seen[z * CX + x] ? 1 : 0);
    for (let z = 0; z < CZ; z++) {
      for (let x = 0; x < CX; x++) {
        let sum = 0;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) sum += blank(x + i, z + j) * (2 - Math.abs(i)) * (2 - Math.abs(j));
        g.globalAlpha = Math.min(1, Math.max(0, (sum / 16 - 0.1) / 0.6));
        g.fillRect(x, z, 1, 1);
      }
    }
    this.todo = [];
    const px = (this.game.player.pos.x - X0) / CELL, pz = (this.game.player.pos.z - Z0) / CELL;
    for (let i = 0; i < seen.length; i++) {
      if (this.painted[i]) continue;
      const cx = i % CX, cz = Math.floor(i / CX);
      let near = false; // neighbours too: they show through the veil's soft edge
      for (let z = Math.max(0, cz - 1); z <= Math.min(CZ - 1, cz + 1); z++) for (let x = Math.max(0, cx - 1); x <= Math.min(CX - 1, cx + 1); x++) near ||= !!seen[z * CX + x];
      if (near) this.todo.push(i);
    }
    const d = (i: number) => Math.hypot((i % CX) - px, Math.floor(i / CX) - pz);
    this.todo.sort((a, b) => d(b) - d(a)); // painted from the end
  }

  private paint(i: number): void {
    const w = this.game.world, cx = i % CX, cz = Math.floor(i / CX), x0 = X0 + cx * CELL, z0 = Z0 + cz * CELL, H = this.heights, px = this.tile.data;
    for (let r = 0; r <= N; r++) for (let c = 0; c <= N; c++) H[r * (N + 1) + c] = w.height(x0 + (c + 0.5) * STEP, z0 + (r + 0.5) * STEP);
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const k = r * (N + 1) + c, y = H[k], e = H[k + 1], s = H[k + N + 1];
        const x = x0 + (c + 0.5) * STEP, z = z0 + (r + 0.5) * STEP;
        let col: RGB;
        if (y < 0) col = mix(SHALLOW, DEEP, Math.min(1, -y / 14));
        else if (w.creekDist(x, z) < 4) col = CREEK;
        else {
          const inland = w.inland(x, z), steep = Math.hypot(e - y, s - y) / STEP;
          col = inland < 42 ? SAND : inland < 95 ? PALMS : mix(FOREST, HIGH, Math.min(1, y / 130));
          col = mix(col, ROCK, Math.min(1, Math.max(w.rockness(x, z), (steep - 0.6) * 1.6, 0)));
          const light = Math.max(-0.22, Math.min(0.18, (e - y + s - y) * 0.16)); // lit from the north-west, as charts are
          col = mix(col, light > 0 ? [255, 250, 230] : LINE, Math.abs(light));
          if (Math.floor(y / 10) !== Math.floor(e / 10) || Math.floor(y / 10) !== Math.floor(s / 10)) col = mix(col, LINE, 0.22); // 10 m contours
        }
        if (y < 0 !== e < 0 || y < 0 !== s < 0) col = mix(col, LINE, 0.75); // the shoreline
        const o = (r * N + c) * 4;
        px[o] = col[0]; px[o + 1] = col[1]; px[o + 2] = col[2]; px[o + 3] = 255;
      }
    }
    this.land.getContext('2d')!.putImageData(this.tile, cx * N, cz * N);
    this.painted[i] = 1;
  }

  private redraw(): void {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      if (!this.isOpen) return;
      const until = performance.now() + PAINT_MS;
      while (this.todo.length && performance.now() < until) this.paint(this.todo.pop()!);
      this.draw();
      if (this.todo.length) this.redraw();
    });
  }

  private draw(): void {
    const el = this.view!, w = el.clientWidth, h = el.clientHeight, ratio = Math.min(3, window.devicePixelRatio || 1);
    if (el.width !== Math.round(w * ratio) || el.height !== Math.round(h * ratio)) { el.width = Math.round(w * ratio); el.height = Math.round(h * ratio); }
    this.x = Math.min(X1, Math.max(X0, this.x)); this.z = Math.min(Z1, Math.max(Z0, this.z));
    const k = this.scale, sx = (x: number) => w / 2 + (x - this.x) * k, sy = (z: number) => h / 2 + (z - this.z) * k;
    const g = el.getContext('2d')!;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.imageSmoothingEnabled = true;
    g.fillStyle = PAPER;
    g.fillRect(0, 0, w, h);
    const area = [sx(X0), sy(Z0), (X1 - X0) * k, (Z1 - Z0) * k] as const;
    g.drawImage(this.land, ...area);
    g.drawImage(this.veil, ...area);

    // a faint 256 m grid, so blank paper still reads as a map
    g.strokeStyle = 'rgba(74, 56, 38, 0.12)';
    g.lineWidth = 1;
    g.beginPath();
    for (let x = X0; x <= X1; x += 256) { g.moveTo(sx(x), area[1]); g.lineTo(sx(x), area[1] + area[3]); }
    for (let z = Z0; z <= Z1; z += 256) { g.moveTo(area[0], sy(z)); g.lineTo(area[0] + area[2], sy(z)); }
    g.stroke();

    if (this.game.journal.has('footprints')) {
      g.strokeStyle = INK;
      g.lineWidth = 2.5;
      g.lineCap = 'round';
      g.setLineDash([0.1, 6]);
      g.beginPath();
      FOOTPRINTS.forEach(([x, z], i) => (i ? g.lineTo(sx(x), sy(z)) : g.moveTo(sx(x), sy(z))));
      g.stroke();
      g.setLineDash([]);
    }
    this.drawPlaces(g, sx, sy);
    this.drawPlayer(g, sx(this.game.player.pos.x), sy(this.game.player.pos.z));
    this.drawFurniture(g, h);
  }

  private drawPlaces(g: CanvasRenderingContext2D, sx: (x: number) => number, sy: (z: number) => number): void {
    const built = this.game.structures.toJSON().map((s) => ({ x: s.x, z: s.z, name: s.type === 'leanto' ? 'Shelter' : 'Campfire', colour: '#c8641e' }));
    const found = PLACES.filter((p) => KNOWN.includes(p.id) || this.game.explored.has(p.x, p.z)).map((p) => ({ x: p.x, z: p.z, name: p.name, colour: INK }));
    const px = sx(this.game.player.pos.x), py = sy(this.game.player.pos.z);
    const taken: [number, number, number][] = [[px, py - 14, 10], [px, py, 10]]; // names keep clear of the player's arrow
    this.names = [];
    g.font = '600 13px Georgia, "Times New Roman", serif';
    g.textAlign = 'center';
    g.textBaseline = 'top';
    g.lineJoin = 'round';
    for (const p of [...found, ...built]) {
      const x = sx(p.x), y = sy(p.z), half = g.measureText(p.name).width / 2;
      this.names.push(p.name);
      g.fillStyle = p.colour;
      g.strokeStyle = PAPER;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, y, 5, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      // below the dot, else above it, else further out; left off where it would cover another name
      const ty = [y + 8, y - 22, y + 18, y - 32].find((t) => taken.every(([tx, tt, th]) => Math.abs(tt - t) > 15 || Math.abs(tx - x) > th + half + 4));
      if (ty === undefined) continue;
      taken.push([x, ty, half]);
      g.lineWidth = 4;
      g.strokeStyle = 'rgba(233, 220, 189, 0.9)';
      g.strokeText(p.name, x, ty);
      g.fillText(p.name, x, ty);
    }
  }

  private drawPlayer(g: CanvasRenderingContext2D, x: number, y: number): void {
    g.save();
    g.translate(x, y);
    g.rotate(-this.game.cam.yaw); // yaw 0 looks north, which is up
    g.beginPath();
    g.moveTo(0, -13); g.lineTo(9, 10); g.lineTo(0, 5); g.lineTo(-9, 10);
    g.closePath();
    g.fillStyle = '#c62f22';
    g.strokeStyle = '#fff8e6';
    g.lineWidth = 2.5;
    g.stroke();
    g.fill();
    g.restore();
  }

  /** North arrow and scale bar. */
  private drawFurniture(g: CanvasRenderingContext2D, h: number): void {
    g.fillStyle = g.strokeStyle = INK;
    g.lineWidth = 2;
    g.font = '700 15px Georgia, "Times New Roman", serif';
    g.fillText('N', 24, 12);
    g.beginPath();
    g.moveTo(24, 30); g.lineTo(30, 46); g.lineTo(24, 42); g.lineTo(18, 46);
    g.closePath();
    g.fill();
    const metres = [25, 50, 100, 200, 500].find((m) => m * this.scale >= 50) ?? 500, len = metres * this.scale;
    g.beginPath();
    g.moveTo(14, h - 20); g.lineTo(14, h - 14); g.lineTo(14 + len, h - 14); g.lineTo(14 + len, h - 20);
    g.stroke();
    g.font = '600 12px Georgia, "Times New Roman", serif';
    g.fillText(`${metres} m`, 14 + len / 2, h - 34);
  }
}
