// Hand-placed set dressing for the Wreck Coast: crash camp debris and the wreck on the reef.
// Original geometry built at load, no downloads (tracked in ASSET_INVENTORY.md). The wreck has no interior yet (Phase 6).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { World } from './World';
import { Colliders } from './Colliders';
import { LANDMARKS } from './WorldData';
import { plankTexture, sailTexture } from './Textures';
import { mulberry32 } from '../util/noise';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const { lerp, clamp } = THREE.MathUtils;

/** Tints a part so parts of different colours can share one mesh and one draw call. */
function tint(g: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const c = new THREE.Color(hex), n = g.getAttribute('position').count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

/** A piece of timber. `boards` is how many planks its faces show (the texture has eight). */
function timber(w: number, h: number, d: number, boards: number, hex: number, from = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.6 + from * 0.13, (uv.getY(i) * boards + from) / 8);
  return tint(g, hex);
}

/** A round pole or rope between two points. */
function spar(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1 = r0, sides = 6, hex = 0x8a7458): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), sides);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i) * 0.12 + 0.005); // grain along the pole, one board, no seams
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()));
  return tint(g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), hex);
}

/** A sea chest crate: planked sides inside a frame of battens, one diagonal brace; `open` lifts the lid off beside it. */
function crate(s: number, open: boolean, seed: number): THREE.BufferGeometry {
  const w = s, h = s * 0.8, d = s * 1.2, b = s * 0.09, frame = 0xc9b48e, side = 0xa88c66, from = seed % 5;
  const parts: THREE.BufferGeometry[] = [];
  const t = 0.03;
  parts.push(timber(w, h, t, 4, side, from).translate(0, 0, d / 2), timber(w, h, t, 4, side, from + 1).translate(0, 0, -d / 2));
  parts.push(timber(d, h, t, 4, side, from + 2).rotateY(Math.PI / 2).translate(w / 2, 0, 0), timber(d, h, t, 4, side, from).rotateY(Math.PI / 2).translate(-w / 2, 0, 0));
  parts.push(timber(w, d, t, 5, open ? 0x4a3a2a : side, from).rotateX(Math.PI / 2).translate(0, open ? -h * 0.3 : h / 2, 0));
  if (open) parts.push(timber(w * 1.04, d * 1.04, t, 5, side, from).rotateX(Math.PI / 2).rotateZ(1.15).translate(w * 0.78, -h * 0.08, 0.05));
  for (const x of [-1, 1]) for (const z of [-1, 1]) parts.push(timber(b, h + 0.02, b, 1, frame, 1).translate((x * w) / 2, 0, (z * d) / 2));
  for (const y of [-1, 1]) for (const k of [-1, 1]) {
    parts.push(timber(w, b, b, 1, frame, 3).translate(0, (y * h) / 2, (k * d) / 2));
    parts.push(timber(d, b, b, 1, frame, 4).rotateY(Math.PI / 2).translate((k * w) / 2, (y * h) / 2, 0));
  }
  const slant = Math.atan2(h, d);
  for (const k of [-1, 1]) parts.push(timber(Math.hypot(h, d) - b * 2, b * 0.8, b * 0.6, 1, frame, 2).rotateZ(slant).rotateY(Math.PI / 2).translate(k * (w / 2 + 0.02), 0, 0));
  return mergeGeometries(parts);
}

/** A bulged cask of staves with four iron hoops, standing on its end. */
function cask(r: number, h: number): THREE.BufferGeometry {
  const at = (t: number) => r * (0.8 + 0.2 * Math.sin(Math.PI * t));
  const profile = [new THREE.Vector2(0, 0.04), new THREE.Vector2(at(0) - 0.03, 0.04), ...Array.from({ length: 9 }, (_, i) => new THREE.Vector2(at(i / 8), (i / 8) * h)), new THREE.Vector2(at(1) - 0.03, h - 0.04), new THREE.Vector2(0, h - 0.04)];
  const body = new THREE.LatheGeometry(profile, 18), uv = body.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i) * 2); // 16 staves
  const parts = [tint(body, 0x8f7049)];
  for (const t of [0.05, 0.28, 0.72, 0.95]) parts.push(tint(new THREE.CylinderGeometry(at(t) + 0.012, at(t) + 0.012, 0.055, 18, 1, true).translate(0, t * h, 0), 0x3d3834));
  return mergeGeometries(parts).translate(0, -h / 2, 0);
}

/** Cloth with its (u, v) placed by `at`, shaded on both sides. */
function cloth(nu: number, nv: number, at: (u: number, v: number) => THREE.Vector3): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1, nu, nv), p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const q = at(p.getX(i) + 0.5, 0.5 - p.getY(i)); p.setXYZ(i, q.x, q.y, q.z); }
  g.computeVertexNormals();
  return g;
}

/** Ship's hull, local metres: bow at z −14, broken stern near z 12, keel at y 0, deck edge near y 6. */
const hullForm = {
  /** `s` 0 (bow) to 1 (stern), `k` 0 (keel) to 1 (deck edge), `side` ±1. */
  at(s: number, k: number, side: number): THREE.Vector3 {
    const beam = 4.5 * Math.pow(Math.sin(Math.min(1, s / 0.42) * Math.PI / 2), 0.75) * (1 - 0.14 * Math.max(0, (s - 0.6) / 0.4));
    const top = 6 + 1.5 * Math.pow(1 - s, 3) + 0.7 * s * s, keel = 1.8 * Math.pow(Math.max(0, 1 - s / 0.14), 2);
    const a = (k * Math.PI) / 2, fine = lerp(1.7, 0.62, Math.min(1, s / 0.4)); // sharp at the bow, full amidships
    const x = beam * Math.pow(Math.sin(a), fine) * (1 - 0.07 * Math.max(0, (k - 0.75) / 0.25));
    const y = keel + (top - keel) * (0.25 * k + 0.75 * (1 - Math.pow(Math.cos(a), 0.8)));
    return V(side * x, y, -14 + 26 * s - 2.4 * Math.pow(1 - s, 5) * k);
  },
};

function meridianHull(): THREE.BufferGeometry {
  const r = mulberry32(71), NS = 30, NK = 12, parts: THREE.BufferGeometry[] = [];
  const paint = new THREE.Color(), rows = [0x46584e, 0x4d5c50, 0x54604f]; // green copper and weed below the waterline
  const torn = Array.from({ length: NK + 1 }, () => 0.9 + r() * 0.1); // where each run of planking ends at the stern
  for (const side of [-1, 1]) {
    const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
    for (let i = 0; i <= NS; i++) for (let j = 0; j <= NK; j++) {
      const s = Math.min(i / NS, torn[j]), p = hullForm.at(s, j / NK, side);
      pos.push(p.x, p.y, p.z);
      uv.push(s * 5, (j / NK) * 2.5);
      const wale = j === 9 || j === NK;
      paint.setHex(j < 6 ? rows[j % 3] : wale ? 0x4a3b2c : 0x9a8260).multiplyScalar(0.86 + r() * 0.22);
      col.push(paint.r, paint.g, paint.b);
    }
    for (let i = 0; i < NS; i++) for (let j = 0; j < NK; j++) {
      // the reef opened her on the landward side; the ribs show through
      if (side === 1 && Math.hypot((i - 20.5) / 3.6, (j - 7.2) / 1.9) < 0.85 + r() * 0.3) continue;
      const a = i * (NK + 1) + j, b = a + NK + 1;
      if (side === 1) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    parts.push(g.toNonIndexed());
    // ribs behind the gash and standing bare past the torn planking
    for (const s of [0.58, 0.64, 0.7, 0.76, 0.82, 0.88, 0.94, 1]) {
      const reach = s > 0.92 ? 0.62 + r() * 0.38 : 1;
      for (let j = 0; j < 7; j++) {
        const a = hullForm.at(s, (j / 7) * reach, side), b = hullForm.at(s, ((j + 1) / 7) * reach, side);
        for (const q of [a, b]) q.x *= 0.955;
        parts.push(spar(a, b, 0.15, 0.15, 4, 0x6b5640).toNonIndexed());
      }
    }
  }
  // stem, keel and the deck, which stops short of the break
  const stem = Array.from({ length: 7 }, (_, j) => hullForm.at(0, j / 6, 1).add(V(0, 0, -0.12)));
  for (let j = 0; j < 6; j++) parts.push(spar(stem[j], stem[j + 1], 0.2, 0.2, 5, 0x4a3b2c).toNonIndexed());
  parts.push(spar(V(0, 0, -11), V(0, 0, 13.4), 0.24, 0.24, 4, 0x3e3a30).toNonIndexed());
  const deck = new THREE.PlaneGeometry(1, 1, 6, 16), dp = deck.getAttribute('position') as THREE.BufferAttribute, du = deck.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < dp.count; i++) {
    const u = dp.getX(i) * 2, v = 0.5 - dp.getY(i), s = clamp(0.02 + v * (0.82 + 0.09 * Math.sin(u * 5)), 0, 1), e = hullForm.at(s, 0.97, 1);
    dp.setXYZ(i, e.x * u, e.y - 0.55 + 0.18 * (1 - u * u), e.z);
    du.setXY(i, s * 5, u * 1.6);
  }
  deck.computeVertexNormals();
  parts.push(tint(deck, 0xb0a084).toNonIndexed());
  // loose planks hanging off the break
  for (let i = 0; i < 6; i++) parts.push(timber(0.1, 0.32, 2 + r() * 2.2, 1, 0x86704f, i).rotateX((r() - 0.5) * 0.5).rotateY((r() - 0.5) * 0.5).translate((i % 2 ? 1 : -1) * (3.3 + r() * 0.6), 2.2 + r() * 3.4, 11.6 + r()).toNonIndexed());
  return mergeGeometries(parts);
}

export function buildProps(world: World, colliders: Colliders): THREE.Group {
  const g = new THREE.Group();
  g.name = 'props';
  const wood = new THREE.MeshLambertMaterial({ map: plankTexture(), vertexColors: true });
  const hullWood = new THREE.MeshLambertMaterial({ map: plankTexture(), vertexColors: true, side: THREE.DoubleSide });
  const canvas = new THREE.MeshLambertMaterial({ map: sailTexture(), alphaTest: 0.5, side: THREE.DoubleSide });

  // Crash camp: everything wooden is one mesh
  const camp = LANDMARKS.find((l) => l.id === 'crash-camp')!;
  const ground = (dx: number, dz: number) => world.height(camp.x + dx, camp.z + dz);
  const debris: THREE.BufferGeometry[] = [];
  const crates: [number, number, number, number][] = [[3.5, -2, 0.3, 0.9], [4.6, -1.1, 1.1, 0.7], [3.9, -3.2, 2.0, 0.8], [-4, 2.5, 0.5, 1.0]];
  crates.forEach(([dx, dz, rot, s], i) => {
    const place = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.05, rot, 0.08)).setPosition(camp.x + dx, ground(dx, dz) + s * 0.35, camp.z + dz);
    debris.push(crate(s, i === 3, i * 3 + 1).applyMatrix4(place));
    colliders.add({ x: camp.x + dx, z: camp.z + dz, r: s * 0.6, y0: -5, y1: ground(dx, dz) + s * 0.8, tag: 'props' });
  });
  debris.push(cask(0.36, 0.95).rotateZ(Math.PI / 2).rotateY(0.35).translate(camp.x - 3, ground(-3, -2) + 0.31, camp.z - 2));

  // torn sail for shade: laced to two oars, its back edge pulled down to two short stakes, with guy ropes to the sand
  const P = (dx: number, y: number, dz: number) => V(camp.x + dx, ground(dx, dz) + y, camp.z + dz);
  const rope = 0xb7a27a;
  const tops = [P(-1.6, 2.25, 4), P(1.6, 2.25, 4)], backs = [P(-1.75, 1.25, 6.5), P(1.75, 1.25, 6.5)];
  for (const [i, sx] of [-1, 1].entries()) {
    debris.push(spar(P(sx * 1.68, -0.2, 3.95), tops[i].clone().add(V(0, 0.18, 0)), 0.045, 0.035, 7, 0xa58c68));
    debris.push(timber(0.17, 0.62, 0.03, 1, 0xb59b74, 2).translate(tops[i].x, tops[i].y + 0.42, tops[i].z)); // the blade of the oar
    debris.push(spar(P(sx * 1.78, -0.2, 6.55), backs[i].clone().add(V(0, 0.08, 0)), 0.035, 0.03, 6, 0x9a8260));
    debris.push(spar(tops[i], P(sx * 2.3, 0.02, 2.5), 0.012, 0.012, 3, rope), spar(backs[i], P(sx * 2.4, 0.02, 7.7), 0.012, 0.012, 3, rope));
    colliders.add({ x: tops[i].x, z: tops[i].z, r: 0.12, y0: -5, y1: 50, tag: 'props' });
    colliders.add({ x: backs[i].x, z: backs[i].z, r: 0.1, y0: -5, y1: 50, tag: 'props' });
  }
  const camping = new THREE.Mesh(mergeGeometries(debris.map((d) => (d.index ? d.toNonIndexed() : d))), wood);
  camping.name = 'camp-debris';
  camping.castShadow = camping.receiveShadow = true;
  g.add(camping);
  const shade = new THREE.Mesh(cloth(16, 10, (u, v) => {
    const a = tops[0].clone().lerp(tops[1], u), b = backs[0].clone().lerp(backs[1], u), p = a.lerp(b, v * 1.08);
    const across = Math.sin(Math.PI * u), along = Math.sin(Math.PI * Math.min(1, v));
    p.y -= 0.2 * across + 0.16 * across * along + 0.02 * Math.sin(u * 26 + v * 5) * (0.4 + across); // it hangs between its ties, with creases
    p.z += (v < 0.5 ? 1 : -1) * 0.1 * across * (1 - along);
    return p;
  }), canvas);
  shade.castShadow = shade.receiveShadow = true;
  g.add(shade);

  // The Meridian, grounded on the reef
  const wreck = LANDMARKS.find((l) => l.id === 'wreck')!;
  const ship = new THREE.Group();
  ship.name = 'meridian';
  const hull = new THREE.Mesh(meridianHull(), hullWood);
  hull.castShadow = hull.receiveShadow = true;
  ship.add(hull);
  // Spars and rigging in one mesh: the leaning mainmast with its yard, a snapped foremast, bowsprit, rail and shrouds.
  const top = V(-0.8, 15.5, -3), yardL = V(-4.2, 10.4, -3.2), yardR = V(4.4, 13.2, -3.2);
  const rig = [
    spar(V(0.8, 1.5, -3), top, 0.32, 0.2, 8), spar(yardL, yardR, 0.13),
    spar(V(0, 4, 5), V(0.4, 9.2, 5.5), 0.3, 0.22, 8), spar(V(0.4, 9, 5.5), V(4.6, 6.1, 7.4), 0.2, 0.12), // the snapped foremast hangs by its rigging
    spar(V(0, 6, -12), V(0, 9.4, -19), 0.2, 0.09), spar(V(0, 9.2, -18.6), top, 0.035, 0.035, 3),
  ];
  for (const s of [-1, 1]) {
    for (const z of [-5, -3.6, -2.2]) rig.push(spar(V(s * 4.2, 6, z + 1), V(-0.6, 13.6, -3), 0.035, 0.035, 3)); // shrouds
    const edge = (z: number, up: number) => hullForm.at((z + 14) / 26, 1, s).add(V(0, up, 0));
    for (let z = -9; z < 7; z += 2) rig.push(spar(edge(z, 0.95), edge(z + 2, 0.95), 0.07, 0.07, 4), spar(edge(z, -0.1), edge(z, 0.95), 0.06, 0.06, 4)); // rail
  }
  const spars = new THREE.Mesh(mergeGeometries(rig), wood);
  spars.castShadow = true;
  ship.add(spars);
  // what is left of the mainsail, torn at the foot
  ship.add(new THREE.Mesh(cloth(10, 7, (u, v) => { // u along the yard, v down from it
    const drop = v * (5.2 - 2.6 * Math.abs(Math.sin(u * 9.4)) - 1.8 * u);
    return V(lerp(yardL.x, yardR.x, 0.06 + u * 0.8), lerp(yardL.y, yardR.y, 0.06 + u * 0.8) - drop, -3.3 - Math.sin(v * 2.6) * (0.5 + 0.4 * Math.sin(u * 7)));
  }), canvas));
  ship.position.set(wreck.x, -2.6, wreck.z);
  ship.rotation.set(0.05, 0.9, 0.22);
  g.add(ship);
  for (let k = -10; k <= 10; k += 5) {
    const v = V(0, 0, -k).applyAxisAngle(V(0, 1, 0), ship.rotation.y);
    colliders.add({ x: wreck.x + v.x, z: wreck.z + v.z, r: 3.8, y0: -10, y1: 4, tag: 'props' });
  }
  return g;
}
