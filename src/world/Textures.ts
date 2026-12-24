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

/**
 * Tileable ground detail packed in one texture, so relief costs no extra texture reads:
 * R = height and brightness (mid-grey = no change), G and B = its slope along u and v (0.5 = flat).
 */
function detail(key: string, seed: number, relief: number, paint: (x: number, y: number, n: Simplex2D, r: () => number) => number): THREE.Texture {
  if (cache.has(key)) return cache.get(key)!;
  const S = 256;
  const [c, g] = canvas(S, S);
  const img = g.createImageData(S, S);
  const n = new Simplex2D(seed);
  const r = mulberry32(seed);
  const v = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) v[y * S + x] = Math.max(0, Math.min(1, paint(x, y, n, r)));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    const du = v[y * S + ((x + 1) & 255)] - v[y * S + ((x + 255) & 255)];
    const dv = v[((y + 1) & 255) * S + x] - v[((y + 255) & 255) * S + x];
    img.data[i] = v[y * S + x] * 255;
    img.data[i + 1] = 127.5 + Math.max(-1, Math.min(1, du * relief)) * 127.5;
    img.data[i + 2] = 127.5 + Math.max(-1, Math.min(1, dv * relief)) * 127.5;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = toTexture(c, true, false);
  t.flipY = false; // keep v pointing the way the slope was measured
  cache.set(key, t);
  return t;
}

// tileable noise helper: blend 4 shifted samples
function tn(n: Simplex2D, x: number, y: number, f: number, S = 256): number {
  const u = x / S, v = y / S;
  const s = (px: number, py: number) => n.noise(px * f, py * f);
  return s(u, v) * (1 - u) * (1 - v) + s(u - 1, v) * u * (1 - v) + s(u, v - 1) * (1 - u) * v + s(u - 1, v - 1) * u * v;
}

/** Wind-ripped sand: soft crests that wander, fork and fade, over fine grain with the odd shell fragment. */
export const sandDetail = () => detail('sand', 11, 3.2, (x, y, n, r) => {
  const warp = tn(n, x, y, 5) * 1.7 + tn(n, x, y, 11) * 0.5;
  const crest = Math.sin((y / 256) * Math.PI * 2 * 13 + warp * 3.2);
  const patch = 0.35 + 0.65 * Math.max(0, Math.min(1, 0.5 + tn(n, x + 90, y + 40, 3) * 1.4));
  const grain = r(), shell = r() > 0.9994 ? 0.3 : 0;
  return 0.5 + 0.075 * crest * patch + 0.05 * tn(n, x, y, 24) + (grain - 0.5) * 0.09 + shell;
});
/** Forest floor: overlapping fallen leaves and twigs on dark earth. */
export const soilDetail = () => detail('soil', 23, 2.4, (x, y, n, r) => {
  const leaves = Math.max(0, tn(n, x, y, 26)) * 0.3 + Math.max(0, tn(n, x + 70, y + 130, 38)) * 0.22;
  const twig = Math.abs(tn(n, x, y, 12)) < 0.025 ? -0.12 : 0;
  return 0.4 + 0.12 * tn(n, x, y, 7) + leaves + twig + (r() - 0.5) * 0.09;
});
/** Basalt: broad facets, layered cracks and pitting. */
export const rockDetail = () => detail('rock', 37, 3.0, (x, y, n, r) => {
  const crack = (f: number, w: number, d: number) => { const a = Math.abs(tn(n, x, y, f)); return a < w ? -d * (1 - a / w) : 0; };
  return 0.54 + 0.17 * tn(n, x, y, 4) + 0.1 * tn(n, x, y, 13) + 0.05 * tn(n, x, y, 40) + crack(6, 0.07, 0.3) + crack(15, 0.06, 0.13) + (r() - 0.5) * 0.06;
});

/** One leaf: a pointed blade with a soft midrib and a light-to-dark turn across it. Drawn along +y from the origin. */
function leaf(g: CanvasRenderingContext2D, len: number, wid: number, hue: number, sat: number, light: number): void {
  const shade = g.createLinearGradient(-wid / 2, 0, wid / 2, 0);
  shade.addColorStop(0, `hsl(${hue},${sat}%,${light * 0.78}%)`);
  shade.addColorStop(0.48, `hsl(${hue},${sat}%,${light}%)`);
  shade.addColorStop(0.53, `hsl(${hue - 6},${sat * 0.9}%,${light * 1.22}%)`);
  shade.addColorStop(1, `hsl(${hue - 4},${sat}%,${light * 1.08}%)`);
  g.fillStyle = shade;
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(wid * 0.75, len * 0.25, wid * 0.5, len * 0.75, 0, len);
  g.bezierCurveTo(-wid * 0.5, len * 0.75, -wid * 0.75, len * 0.25, 0, 0);
  g.fill();
}

/** Palm frond: a rib with narrow drooping leaflets, on transparent background. Mapped along a strip (u across, v along). */
export function palmFrondTexture(): THREE.Texture {
  if (cache.has('frond')) return cache.get('frond')!;
  const [c, g] = canvas(256, 512);
  const r = mulberry32(5);
  for (let i = 0; i < 88; i++) {
    const y = 6 + i * 5.6;
    const len = 116 * Math.pow(Math.sin(Math.PI * Math.min(1, (y / 512) * 0.94 + 0.05)), 0.7) + 8;
    for (const side of [-1, 1]) {
      if (r() < 0.05) continue; // a few are torn away
      g.save();
      g.translate(128, y);
      g.rotate(side * (-1.32 + r() * 0.16));
      const old = r() < 0.1;
      leaf(g, len * (0.88 + r() * 0.16), 6 + r() * 2, old ? 50 + r() * 12 : 84 + r() * 18, old ? 34 : 34 + r() * 14, old ? 32 : 20 + r() * 11);
      g.restore();
    }
  }
  g.strokeStyle = '#8a8148';
  g.lineWidth = 6;
  g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 512); g.stroke();
  const t = toTexture(c, false);
  cache.set('frond', t);
  return t;
}

/** Broadleaf cluster card for jungle canopy and bushes: dark leaves deep inside, lighter ones on top. */
export function leafClusterTexture(key: 'canopy' | 'bush' | 'canopyDark' = 'canopy'): THREE.Texture {
  if (cache.has('leaf-' + key)) return cache.get('leaf-' + key)!;
  const S = 256;
  const [c, g] = canvas(S, S);
  const r = mulberry32(key === 'canopy' ? 7 : key === 'bush' ? 9 : 13);
  const hue = key === 'bush' ? 84 : key === 'canopyDark' ? 100 : 90;
  const N = key === 'bush' ? 170 : 230;
  for (let i = 0; i < N; i++) {
    const depth = i / N; // 0 = back
    const a = r() * Math.PI * 2, rad = Math.sqrt(r()) * 104;
    const L = (key === 'bush' ? 30 : 23) * (0.75 + r() * 0.6);
    g.save();
    g.translate(S / 2 + Math.cos(a) * rad, S / 2 + Math.sin(a) * rad);
    g.rotate(a - Math.PI / 2 + (r() - 0.5) * 1.9); // leaves point outward, loosely
    leaf(g, L, L * (0.4 + r() * 0.12), hue + (r() - 0.5) * 22, 30 + r() * 18, (key === 'canopyDark' ? 13 : 15) + depth * 13 + r() * 6);
    g.restore();
  }
  const t = toTexture(c, false);
  cache.set('leaf-' + key, t);
  return t;
}

export function fernTexture(): THREE.Texture {
  if (cache.has('fern')) return cache.get('fern')!;
  const [c, g] = canvas(128, 256);
  const r = mulberry32(17);
  for (let i = 0; i < 46; i++) {
    const y = 6 + i * 5.3;
    const len = 56 * Math.pow(Math.sin(Math.PI * Math.min(1, (y / 256) * 0.9 + 0.08)), 0.8) + 4;
    for (const side of [-1, 1]) {
      g.save(); g.translate(64, y); g.rotate(side * (-1.75 + r() * 0.12));
      leaf(g, len, 7.5, 86 + r() * 14, 38 + r() * 12, 21 + r() * 11);
      g.restore();
    }
  }
  g.strokeStyle = '#5b5a2a'; g.lineWidth = 3; g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 256); g.stroke();
  const t = toTexture(c, false);
  cache.set('fern', t);
  return t;
}

export function grassTexture(): THREE.Texture {
  if (cache.has('grass')) return cache.get('grass')!;
  const [c, g] = canvas(256, 256);
  const r = mulberry32(19);
  for (let i = 0; i < 95; i++) {
    // blades fan out from a clump, dark at the root and dry at the tip
    const u = (r() + r()) / 2, x = 40 + u * 176, h = 90 + r() * 150 * (1 - Math.abs(u - 0.5)), bend = (u - 0.5) * 150 + (r() - 0.5) * 50;
    const hue = 58 + r() * 26, tip = g.createLinearGradient(0, 256, 0, 256 - h);
    tip.addColorStop(0, `hsl(${hue + 12},34%,16%)`);
    tip.addColorStop(0.55, `hsl(${hue + 6},36%,${27 + r() * 8}%)`);
    tip.addColorStop(1, `hsl(${hue - 8},36%,${42 + r() * 10}%)`);
    g.fillStyle = tip;
    const w = 2.6 + r() * 2.2, tx = x + bend, ty = 256 - h;
    g.beginPath(); g.moveTo(x - w, 256); g.quadraticCurveTo(x + bend * 0.2 - w * 0.7, 256 - h * 0.6, tx, ty); g.quadraticCurveTo(x + bend * 0.2 + w * 0.7, 256 - h * 0.6, x + w, 256); g.fill();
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
  g.fillStyle = kind === 'palm' ? '#94866f' : '#76695a';
  g.fillRect(0, 0, 128, 256);
  // weathering: broad pale and dark blotches (lichen, damp)
  for (let i = 0; i < 60; i++) {
    const x = r() * 128, y = r() * 256, rad = 8 + r() * 26;
    for (const ox of [-128, 0, 128]) for (const oy of [-256, 0, 256]) {
      const b = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      const tone = i % 3 === 0 ? '190,184,160' : i % 3 === 1 ? '58,48,38' : '112,116,78';
      b.addColorStop(0, `rgba(${tone},0.2)`); b.addColorStop(1, `rgba(${tone},0)`);
      g.fillStyle = b; g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
    }
  }
  if (kind === 'palm') {
    // old frond scars: uneven rings, dark below and pale above
    for (let k = 0; k < 16; k++) {
      const y0 = k * 16 + r() * 5, amp = 1 + r() * 2, ph = r() * 6;
      for (let x = 0; x < 128; x += 2) {
        const y = y0 + Math.sin((x / 128) * Math.PI * 4 + ph) * amp;
        g.fillStyle = `rgba(48,38,28,${0.3 + r() * 0.35})`; g.fillRect(x, y, 2, 2 + r() * 2);
        g.fillStyle = `rgba(214,202,176,${0.1 + r() * 0.2})`; g.fillRect(x, y - 2, 2, 2);
      }
    }
    for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(52,42,32,${0.12 + r() * 0.2})`; g.lineWidth = 0.8; const x = r() * 128, y = r() * 256; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y + 8 + r() * 14); g.stroke(); }
  } else {
    for (let i = 0; i < 70; i++) {
      const x = r() * 128, w = 1 + r() * 3;
      for (const [ox, col] of [[0, `rgba(42,34,27,${0.28 + r() * 0.3})`], [w, `rgba(170,156,134,${0.12 + r() * 0.16})`]] as [number, string][]) {
        g.strokeStyle = col; g.lineWidth = w;
        g.beginPath(); g.moveTo(x + ox, 0); g.bezierCurveTo(x + ox + 8, 80, x + ox - 8, 170, x + ox, 256); g.stroke();
      }
    }
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(104,122,66,${0.06 + r() * 0.16})`; g.beginPath(); g.ellipse(r() * 128, r() * 256, 5 + r() * 9, 9 + r() * 18, 0, 0, 7); g.fill(); }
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

/** Weathered planking: eight boards along u with seams, butt joints, trenails and rust. Pale, so vertex colours can tint it. */
export function plankTexture(): THREE.Texture {
  if (cache.has('planks')) return cache.get('planks')!;
  const [c, g] = canvas(256, 256);
  const r = mulberry32(47);
  for (let b = 0; b < 8; b++) {
    const y = b * 32, l = 52 + r() * 14;
    g.fillStyle = `hsl(${30 + r() * 8},${16 + r() * 10}%,${l}%)`;
    g.fillRect(0, y, 256, 32);
    for (let i = 0; i < 26; i++) { // grain
      const gy = y + 2 + r() * 28, x = r() * 256, len = 40 + r() * 160, dark = r() < 0.7;
      g.strokeStyle = dark ? `rgba(58,42,28,${0.1 + r() * 0.22})` : `rgba(235,225,205,${0.08 + r() * 0.16})`;
      g.lineWidth = 0.6 + r() * 1.3;
      for (const ox of [-256, 0]) { g.beginPath(); g.moveTo(x + ox, gy); g.bezierCurveTo(x + ox + len * 0.3, gy + (r() - 0.5) * 4, x + ox + len * 0.7, gy + (r() - 0.5) * 4, x + ox + len, gy); g.stroke(); }
    }
    g.fillStyle = 'rgba(24,17,11,0.85)'; g.fillRect(0, y, 256, 2.4); // seam
    g.fillStyle = 'rgba(245,235,215,0.22)'; g.fillRect(0, y + 2.4, 256, 1.6);
    const joint = r() * 256;
    g.fillStyle = 'rgba(24,17,11,0.8)'; g.fillRect(joint, y, 2, 32);
    for (const nx of [joint - 6, joint + 7, joint + 128]) for (const ny of [9, 24]) {
      g.fillStyle = 'rgba(40,24,14,0.85)'; g.beginPath(); g.arc((nx + 256) % 256, y + ny, 1.7, 0, 7); g.fill();
      g.fillStyle = 'rgba(120,66,30,0.22)'; g.fillRect((nx + 255) % 256, y + ny, 2.4, 32 - ny); // rust run
    }
  }
  const t = toTexture(c, true);
  cache.set('planks', t);
  return t;
}

/** Old sailcloth: sewn panels, salt stains and a frayed lower edge on a transparent background. */
export function sailTexture(): THREE.Texture {
  if (cache.has('sail')) return cache.get('sail')!;
  const [c, g] = canvas(256, 256);
  const r = mulberry32(53);
  g.fillStyle = '#cfc4a9'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 46; i++) {
    const x = r() * 256, y = r() * 256, rad = 14 + r() * 46, b = g.createRadialGradient(x, y, rad * 0.4, x, y, rad), tone = i % 3 ? '120,98,64' : '240,234,216';
    b.addColorStop(0, `rgba(${tone},0.09)`); b.addColorStop(0.85, `rgba(${tone},0.15)`); b.addColorStop(1, `rgba(${tone},0)`);
    g.fillStyle = b; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let y = 0; y < 256; y += 2) { g.fillStyle = `rgba(90,74,50,${r() * 0.07})`; g.fillRect(0, y, 256, 1); } // weave
  for (let k = 1; k < 5; k++) {
    const x = k * 51;
    g.fillStyle = 'rgba(92,74,48,0.35)'; g.fillRect(x, 0, 1.6, 256); g.fillStyle = 'rgba(250,244,226,0.3)'; g.fillRect(x + 1.6, 0, 3, 256);
    g.fillStyle = 'rgba(80,62,40,0.5)'; for (let y = 3; y < 256; y += 8) g.fillRect(x + 4.6, y, 1.2, 4);
  }
  // hem along the top, torn along the bottom, two old holes
  g.fillStyle = 'rgba(84,66,42,0.4)'; g.fillRect(0, 0, 256, 7);
  g.globalCompositeOperation = 'destination-out';
  g.beginPath(); g.moveTo(-2, 258);
  for (let x = -2; x <= 258; x += 5) g.lineTo(x, 246 - r() * 16 - (r() < 0.12 ? 26 * r() : 0));
  g.lineTo(258, 258); g.fill();
  for (const [x, y, a, b] of [[70, 168, 9, 4], [186, 96, 5, 9]]) { g.beginPath(); g.ellipse(x, y, a, b, 0.5, 0, 7); g.fill(); }
  g.globalCompositeOperation = 'source-over';
  const t = toTexture(c, false);
  cache.set('sail', t);
  return t;
}

/** A patch of fallen leaves and twigs seen from above, thinning out at its edge. */
export function litterTexture(): THREE.Texture {
  if (cache.has('litter')) return cache.get('litter')!;
  const S = 256, [c, g] = canvas(S, S);
  const r = mulberry32(59);
  for (let i = 0; i < 12; i++) {
    g.save(); g.translate(S / 2 + (r() - 0.5) * 150, S / 2 + (r() - 0.5) * 150); g.rotate(r() * 7);
    g.strokeStyle = `hsl(28,${16 + r() * 12}%,${13 + r() * 12}%)`; g.lineWidth = 1 + r() * 1.8;
    g.beginPath(); g.moveTo(-24, 0); g.quadraticCurveTo(0, (r() - 0.5) * 14, 24 + r() * 10, 0); g.stroke(); g.restore();
  }
  for (let i = 0; i < 210; i++) {
    const a = r() * Math.PI * 2, rad = Math.pow(r(), 0.62) * 116, L = 9 + r() * 12, fresh = r() < 0.12;
    g.save(); g.translate(S / 2 + Math.cos(a) * rad, S / 2 + Math.sin(a) * rad); g.rotate(r() * 7);
    leaf(g, L, L * (0.36 + r() * 0.2), fresh ? 62 + r() * 22 : 26 + r() * 16, 14 + r() * 20, (fresh ? 17 : 11) + r() * 15);
    g.restore();
  }
  const t = toTexture(c, false);
  cache.set('litter', t);
  return t;
}
