// Procedural plant and rock meshes. Original geometry, generated at load (no downloads).
// Each builder returns parts that share one material per part, so they instance cheaply.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, Simplex2D } from '../util/noise';

export interface PlantParts { trunk?: THREE.BufferGeometry; leaves?: THREE.BufferGeometry; height: number; trunkRadius: number }

/** A tapered tube along a list of points (radius per point). */
function taperedTube(points: THREE.Vector3[], radii: number[], radial: number, vRepeat: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  // one reference direction for the whole tube: switching it part-way twists the rings and pinches the trunk
  const ref = Math.abs(new THREE.Vector3().subVectors(points[points.length - 1], points[0]).normalize().y) > 0.7 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  let lenAcc = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const next = points[Math.min(i + 1, points.length - 1)];
    const prev = points[Math.max(i - 1, 0)];
    const tan = new THREE.Vector3().subVectors(next, prev).normalize();
    const side = new THREE.Vector3().crossVectors(tan, ref).normalize();
    const bin = new THREE.Vector3().crossVectors(side, tan).normalize();
    if (i > 0) lenAcc += p.distanceTo(points[i - 1]);
    for (let k = 0; k <= radial; k++) {
      const a = (k / radial) * Math.PI * 2;
      const n = new THREE.Vector3().addScaledVector(side, Math.cos(a)).addScaledVector(bin, Math.sin(a));
      pos.push(p.x + n.x * radii[i], p.y + n.y * radii[i], p.z + n.z * radii[i]);
      nor.push(n.x, n.y, n.z);
      uv.push(k / radial, (lenAcc / vRepeat));
    }
  }
  for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < radial; k++) {
    const a = i * (radial + 1) + k, b = a + radial + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** A card (quad) with normals pointing up-ish so canopy lighting reads as a volume, not flat planes. */
function card(center: THREE.Vector3, size: number, rng: () => number, normalBias: THREE.Vector3): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(size, size);
  g.rotateX(-Math.PI / 2 + (rng() - 0.5) * 1.6);
  g.rotateY(rng() * Math.PI * 2);
  g.rotateZ((rng() - 0.5) * 0.9);
  g.translate(center.x, center.y, center.z);
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < n.count; i++) {
    const v = new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i)).add(normalBias).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

export function palmGeometry(seed: number, lite = false): PlantParts {
  const r = mulberry32(seed);
  const H = 8 + r() * 4;
  const lean = 0.18 + r() * 0.25;
  const pts: THREE.Vector3[] = [], radii: number[] = [];
  const rings = lite ? 4 : 12;
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    pts.push(new THREE.Vector3(Math.sin(t * 1.3) * lean * H * 0.5 * t, t * H, 0));
    radii.push(0.26 - 0.1 * t + (i === 0 ? 0.08 : 0));
  }
  const trunk = taperedTube(pts, radii, lite ? 4 : 7, 1.4);
  const top = pts[pts.length - 1];
  const fronds: THREE.BufferGeometry[] = [];
  const count = lite ? 7 : 11;
  for (let f = 0; f < count; f++) {
    const ang = (f / count) * Math.PI * 2 + r() * 0.3;
    const L = 3.6 + r() * 1.2, W = 1.25;
    const lift = 0.5 + r() * 0.6;
    const dir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const segs = lite ? 2 : 6;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const c = top.clone().addScaledVector(dir, L * t).add(new THREE.Vector3(0, lift * t * 2.2 - 2.6 * t * t, 0));
      for (let k = 0; k < 3; k++) {
        const s = k - 1;
        const fold = s === 0 ? 0.14 * Math.sin(Math.PI * t) : 0;
        const p = c.clone().addScaledVector(side, s * W * 0.5).add(new THREE.Vector3(0, fold - Math.abs(s) * 0.12 * t, 0));
        pos.push(p.x, p.y, p.z);
        uv.push(k / 2, 1 - t);
      }
      if (i < segs) for (let k = 0; k < 2; k++) {
        const a = i * 3 + k, b = a + 3;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    // bias normals upward for softer canopy shading
    const n = g.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 0; i < n.count; i++) { const v = new THREE.Vector3(n.getX(i), Math.abs(n.getY(i)) + 0.6, n.getZ(i)).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
    fronds.push(g);
  }
  return { trunk, leaves: mergeGeometries(fronds), height: H, trunkRadius: 0.28 };
}

export function jungleTreeGeometry(seed: number, scale = 1, lite = false): PlantParts {
  const r = mulberry32(seed);
  const H = (13 + r() * 7) * scale;
  const pts: THREE.Vector3[] = [], radii: number[] = [];
  const bx = (r() - 0.5) * 1.5, bz = (r() - 0.5) * 1.5;
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    pts.push(new THREE.Vector3(bx * t * t, t * H, bz * t * t));
    radii.push((0.34 - 0.2 * t) * scale + (i === 0 ? 0.18 * scale : 0));
  }
  const parts: THREE.BufferGeometry[] = [lite ? taperedTube([pts[0], pts[4], pts[8]], [radii[0], radii[4], radii[8]], 4, 2.2) : taperedTube(pts, radii, 7, 2.2)];
  // buttress roots
  for (let b = 0; b < (lite ? 0 : 4); b++) {
    const a = (b / 4) * Math.PI * 2 + r() * 0.6;
    const root = new THREE.BoxGeometry(0.16 * scale, 1.6 * scale, 1.5 * scale);
    root.translate(0, 0.8 * scale, 0.75 * scale);
    const pa = root.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {
      const y = pa.getY(i), z = pa.getZ(i);
      if (y > 1.2 * scale) pa.setZ(i, z * 0.25); // taper to a wedge
    }
    root.computeVertexNormals();
    root.rotateY(a);
    parts.push(root.toNonIndexed());
  }
  // branches + canopy clusters
  const leaves: THREE.BufferGeometry[] = [];
  const clusters = 4 + Math.floor(r() * 3);
  const crown = pts[pts.length - 1];
  for (let c = 0; c < clusters; c++) {
    const a = (c / clusters) * Math.PI * 2 + r();
    const reach = (2.5 + r() * 2.5) * scale;
    const start = pts[5 + Math.floor(r() * 3)];
    const end = new THREE.Vector3(crown.x + Math.cos(a) * reach, start.y + (1.5 + r() * 2.5) * scale, crown.z + Math.sin(a) * reach);
    const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, 0.6 * scale, 0));
    if (!lite) parts.push(taperedTube([start, mid, end], [0.16 * scale, 0.11 * scale, 0.06 * scale], 5, 2));
    const nCards = lite ? 4 : Math.round(12 * Math.sqrt(scale));
    for (let k = 0; k < nCards; k++) {
      const off = new THREE.Vector3((r() - 0.5) * 2, (r() - 0.3) * 1.1, (r() - 0.5) * 2).multiplyScalar((lite ? 1.2 : 2.3) * scale);
      leaves.push(card(end.clone().add(off), (lite ? 6.5 : 2.8 + r() * 1.4) * Math.sqrt(scale), r, new THREE.Vector3(0, 0.9, 0).add(off.clone().normalize().multiplyScalar(0.5))));
    }
  }
  const trunk = parts.length === 1 ? parts[0] : mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  return { trunk, leaves: mergeGeometries(leaves), height: H, trunkRadius: 0.38 * scale };
}

export function bushGeometry(seed: number): PlantParts {
  const r = mulberry32(seed);
  const cards: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const off = new THREE.Vector3((r() - 0.5) * 1.2, 0.5 + r() * 0.7, (r() - 0.5) * 1.2);
    cards.push(card(off, 1.3 + r() * 0.6, r, new THREE.Vector3(0, 1, 0)));
  }
  return { leaves: mergeGeometries(cards), height: 1.5, trunkRadius: 0 };
}

export function fernGeometry(seed: number): PlantParts {
  const r = mulberry32(seed);
  const fronds: THREE.BufferGeometry[] = [];
  const n = 7;
  for (let f = 0; f < n; f++) {
    const a = (f / n) * Math.PI * 2 + r() * 0.4;
    const L = 1.0 + r() * 0.5;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const c = dir.clone().multiplyScalar(L * t).add(new THREE.Vector3(0, 0.9 * t - 0.75 * t * t + 0.05, 0));
      for (const s of [-1, 1]) { const p = c.clone().addScaledVector(side, s * 0.22); pos.push(p.x, p.y, p.z); uv.push(s < 0 ? 0 : 1, 1 - t); }
      if (i < 4) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 3).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(idx);
    fronds.push(g);
  }
  return { leaves: mergeGeometries(fronds), height: 0.8, trunkRadius: 0 };
}

export function grassGeometry(): PlantParts {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.PlaneGeometry(1.0, 0.7);
    g.translate(0, 0.35, 0);
    g.rotateY((i / 3) * Math.PI);
    const n = g.getAttribute('normal') as THREE.BufferAttribute;
    for (let k = 0; k < n.count; k++) n.setXYZ(k, 0, 1, 0);
    parts.push(g);
  }
  return { leaves: mergeGeometries(parts), height: 0.7, trunkRadius: 0 };
}

export function rockGeometry(seed: number): THREE.BufferGeometry {
  const r = mulberry32(seed);
  const n = new Simplex2D(seed);
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const sx = 1 + r() * 0.6, sy = 0.55 + r() * 0.4, sz = 0.8 + r() * 0.5;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + 0.22 * n.noise(x * 1.7 + seed, z * 1.7 + y);
    p.setXYZ(i, x * sx * k, Math.max(y * sy * k, -0.3), z * sz * k);
  }
  const ng = g.toNonIndexed();
  ng.computeVertexNormals();
  return ng;
}

/** What covers the ground between the ferns: two overlapping leaf patches lying flat, and a few low seedlings. */
export function floorGeometry(seed: number): { litter: THREE.BufferGeometry; sprouts: THREE.BufferGeometry } {
  const r = mulberry32(seed);
  const up = (g: THREE.BufferGeometry) => { const n = g.getAttribute('normal') as THREE.BufferAttribute; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); return g; };
  const litter: THREE.BufferGeometry[] = [], sprouts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 2; i++) {
    const g = new THREE.PlaneGeometry(3.3, 3.3);
    g.rotateX(-Math.PI / 2).rotateY(r() * 6).translate((r() - 0.5) * 2.2, 0.035 + i * 0.02, (r() - 0.5) * 2.2);
    litter.push(up(g));
  }
  for (let i = 0; i < 5; i++) {
    const s = 0.34 + r() * 0.34, x = (r() - 0.5) * 2.6, z = (r() - 0.5) * 2.6, turn = r() * 3;
    for (let k = 0; k < 2; k++) {
      const g = new THREE.PlaneGeometry(s, s);
      g.rotateX(-1.05).translate(0, s * 0.32, s * 0.12).rotateY(turn + k * Math.PI).translate(x, 0, z);
      sprouts.push(up(g));
    }
  }
  return { litter: mergeGeometries(litter), sprouts: mergeGeometries(sprouts) };
}
