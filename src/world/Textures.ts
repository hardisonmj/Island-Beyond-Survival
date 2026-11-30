// Procedurally painted textures (canvas). Original work, no external files, nothing to license.
// Production art will replace these with authored PBR texture sets (see ASSET_INVENTORY.md).

import * as THREE from 'three';
import { Simplex2D, mulberry32 } from '../util/noise';

const cache = new Map<string, THREE.Texture>();

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

function toTexture(c: HTMLCanvasElement, repeat = true, srgb = true): THREE.Texture {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Greyscale tileable detail map, mid-grey = no change. */
function detail(key: string, seed: number, paint: (x: number, y: number, n: Simplex2D, r: () => number) => number): THREE.Texture {
  if (cache.has(key)) return cache.get(key)!;
  const S = 256;
  const [c, g] = canvas(S, S);
  const img = g.createImageData(S, S);
  const n = new Simplex2D(seed);
  const r = mulberry32(seed);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    // tileable by sampling noise on a torus
    const a = (x / S) * Math.PI * 2, b = (y / S) * Math.PI * 2;
    void a; void b;
    const v = Math.max(0, Math.min(255, paint(x, y, n, r) * 255));
    const i = (y * S + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = toTexture(c, true, false);
  cache.set(key, t);
  return t;
}

// tileable noise helper: blend 4 shifted samples
function tn(n: Simplex2D, x: number, y: number, f: number, S = 256): number {
  const u = x / S, v = y / S;
  const s = (px: number, py: number) => n.noise(px * f, py * f);
  return s(u, v) * (1 - u) * (1 - v) + s(u - 1, v) * u * (1 - v) + s(u, v - 1) * (1 - u) * v + s(u - 1, v - 1) * u * v;
}

export const sandDetail = () => detail('sand', 11, (x, y, n, r) => 0.5 + 0.12 * tn(n, x, y, 6) + 0.1 * tn(n, x, y, 40) + (r() - 0.5) * 0.18);
export const soilDetail = () => detail('soil', 23, (x, y, n, r) => {
  const leaf = tn(n, x, y, 22) > 0.35 ? 0.15 : 0;
  return 0.48 + 0.18 * tn(n, x, y, 8) + leaf + (r() - 0.5) * 0.12;
});
export const rockDetail = () => detail('rock', 37, (x, y, n, r) => {
  const cracks = Math.abs(tn(n, x, y, 10)) < 0.05 ? -0.25 : 0;
  return 0.5 + 0.2 * tn(n, x, y, 4) + 0.12 * tn(n, x, y, 18) + cracks + (r() - 0.5) * 0.08;
});

/** Palm frond: a rib with drooping leaflets, on transparent background. Mapped along a strip (u across, v along). */
export function palmFrondTexture(): THREE.Texture {
  if (cache.has('frond')) return cache.get('frond')!;
  const [c, g] = canvas(128, 512);
  const r = mulberry32(5);
  g.clearRect(0, 0, 128, 512);
  for (let i = 0; i < 70; i++) {
    const y = 12 + i * 7;
    const len = 58 * Math.sin(Math.PI * Math.min(1, (y / 512) * 1.05)) + 6;
    for (const side of [-1, 1]) {
      const hue = 85 + r() * 25, light = 24 + r() * 14;
      g.strokeStyle = `hsl(${hue},${45 + r() * 15}%,${light}%)`;
      g.lineWidth = 4.5;
      g.beginPath();
      g.moveTo(64, y);
      g.quadraticCurveTo(64 + side * len * 0.5, y + 6, 64 + side * len, y + 18 + r() * 6);
      g.stroke();
    }
  }
  g.strokeStyle = '#6f6a3a';
  g.lineWidth = 4;
  g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 512); g.stroke();
  const t = toTexture(c, false);
  cache.set('frond', t);
  return t;
}

/** Broadleaf cluster card for jungle canopy and bushes. */
export function leafClusterTexture(key: 'canopy' | 'bush' | 'canopyDark' = 'canopy'): THREE.Texture {
  if (cache.has('leaf-' + key)) return cache.get('leaf-' + key)!;
  const S = 256;
  const [c, g] = canvas(S, S);
  const r = mulberry32(key === 'canopy' ? 7 : key === 'bush' ? 9 : 13);
  const baseHue = key === 'bush' ? 95 : key === 'canopyDark' ? 120 : 105;
  for (let i = 0; i < 90; i++) {
    const a = r() * Math.PI * 2, rad = Math.sqrt(r()) * 100;
    const x = S / 2 + Math.cos(a) * rad, y = S / 2 + Math.sin(a) * rad;
    const L = 26 + r() * 22, W = L * (0.38 + r() * 0.15);
    g.save();
    g.translate(x, y);
    g.rotate(r() * Math.PI * 2);
    g.fillStyle = `hsl(${baseHue + (r() - 0.5) * 30},${40 + r() * 25}%,${16 + r() * 18}%)`;
    g.beginPath();
    g.ellipse(0, 0, W / 2, L / 2, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(200,220,150,0.25)';
    g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(0, -L / 2); g.lineTo(0, L / 2); g.stroke();
    g.restore();
  }
  const t = toTexture(c, false);
  cache.set('leaf-' + key, t);
  return t;
}

export function fernTexture(): THREE.Texture {
  if (cache.has('fern')) return cache.get('fern')!;
  const [c, g] = canvas(64, 256);
  const r = mulberry32(17);
  for (let i = 0; i < 40; i++) {
    const y = 8 + i * 6;
    const len = 26 * Math.sin(Math.PI * (y / 256)) + 3;
    g.strokeStyle = `hsl(${100 + r() * 20},55%,${22 + r() * 12}%)`;
    g.lineWidth = 3;
    for (const side of [-1, 1]) { g.beginPath(); g.moveTo(32, y); g.lineTo(32 + side * len, y - 6); g.stroke(); }
  }
  g.strokeStyle = '#3c5a22'; g.lineWidth = 2; g.beginPath(); g.moveTo(32, 0); g.lineTo(32, 256); g.stroke();
  const t = toTexture(c, false);
  cache.set('fern', t);
  return t;
}

export function grassTexture(): THREE.Texture {
  if (cache.has('grass')) return cache.get('grass')!;
  const [c, g] = canvas(128, 128);
  const r = mulberry32(19);
  for (let i = 0; i < 60; i++) {
    const x = 8 + r() * 112, h = 50 + r() * 75, bend = (r() - 0.5) * 30;
    g.strokeStyle = `hsl(${70 + r() * 30},${40 + r() * 20}%,${30 + r() * 20}%)`;
    g.lineWidth = 2 + r() * 1.5;
    g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x + bend * 0.3, 128 - h * 0.6, x + bend, 128 - h); g.stroke();
  }
  const t = toTexture(c, false);
  cache.set('grass', t);
  return t;
}

export function barkTexture(kind: 'palm' | 'jungle'): THREE.Texture {
  const key = 'bark-' + kind;
  if (cache.has(key)) return cache.get(key)!;
  const [c, g] = canvas(128, 256);
  const r = mulberry32(kind === 'palm' ? 29 : 31);
  g.fillStyle = kind === 'palm' ? '#8a7a62' : '#5d5246';
  g.fillRect(0, 0, 128, 256);
  if (kind === 'palm') {
    for (let y = 0; y < 256; y += 9 + r() * 4) {
      g.fillStyle = `rgba(50,40,30,${0.35 + r() * 0.3})`;
      g.fillRect(0, y, 128, 2 + r() * 2);
    }
  } else {
    for (let i = 0; i < 70; i++) {
      g.strokeStyle = `rgba(${30 + r() * 30},${28 + r() * 20},${22},${0.4 + r() * 0.4})`;
      g.lineWidth = 1 + r() * 3;
      const x = r() * 128;
      g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 8, 80, x - 8, 170, x + (r() - 0.5) * 10, 256); g.stroke();
    }
    for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(110,130,70,${r() * 0.25})`; g.fillRect(r() * 128, r() * 256, 10, 18); }
  }
  const t = toTexture(c, true);
  cache.set(key, t);
  return t;
}

export function thatchTexture(): THREE.Texture {
  if (cache.has('thatch')) return cache.get('thatch')!;
  const [c, g] = canvas(256, 256);
  const r = mulberry32(41);
  g.fillStyle = '#6b6232'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 600; i++) {
    const x = r() * 256, y = r() * 256;
    g.strokeStyle = `hsl(${55 + r() * 25},${35 + r() * 20}%,${25 + r() * 25}%)`;
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 8, y + 30 + r() * 20); g.stroke();
  }
  const t = toTexture(c, true);
  cache.set('thatch', t);
  return t;
}

export function woodTexture(): THREE.Texture {
  if (cache.has('wood')) return cache.get('wood')!;
  const [c, g] = canvas(128, 128);
  const r = mulberry32(43);
  g.fillStyle = '#7a5c3c'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(40,25,10,${0.2 + r() * 0.3})`; g.lineWidth = 1 + r() * 2; const y = r() * 128; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(40, y + 4, 80, y - 4, 128, y); g.stroke(); }
  const t = toTexture(c, true);
  cache.set('wood', t);
  return t;
}
