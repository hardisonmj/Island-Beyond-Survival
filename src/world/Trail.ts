// Signs of someone else (docs/STORYBOARD.md, scene 1.6). C1-08: a line of bare footprints on the beach east of camp.
// The route is authored in WorldData (FOOTPRINTS). Hidden until the story shows it (C1-10).

import * as THREE from 'three';
import { World } from './World';
import { smoothPath } from './Heightfield';
import { FOOTPRINTS } from './WorldData';
import { mulberry32 } from '../util/noise';

const STEP = 0.72, WIDTH = 0.17, LENGTH = 0.36; // metres; a touch larger than life so they read on a phone

/** One bare right foot, toes up: alpha is how deep the sand is pressed. Left feet mirror the UVs. */
function footTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.filter = 'blur(2px)';
  const oval = (x: number, y: number, rx: number, ry: number, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); g.fill(); };
  oval(33, 103, 13, 16);            // heel
  oval(39, 74, 9, 26, 0.08);        // outer edge (the arch stays clear)
  oval(32, 47, 18, 14, -0.2);       // ball
  oval(17, 23, 7, 9); oval(30, 18, 5, 7); oval(39, 20, 4.5, 6); oval(47, 25, 4, 5.5); oval(53, 32, 3.5, 5); // toes
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

export class FootprintTrail {
  readonly mesh: THREE.Mesh;
  readonly count: number;
  private readonly path = smoothPath(FOOTPRINTS);

  constructor(world: World) {
    const r = mulberry32(136);
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    let left = STEP / 2, n = 0;
    for (let i = 0; i < this.path.length - 1; i++) {
      const [ax, az] = this.path[i], [bx, bz] = this.path[i + 1];
      const len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len;
      for (; left < len; left += STEP * (0.92 + r() * 0.16)) {
        const side = n % 2 ? 1 : -1; // +1 = right foot
        const turn = side * 0.12 + (r() - 0.5) * 0.12; // feet point slightly outward
        const fx = dx - dz * turn, fz = dz + dx * turn;
        const cx = ax + dx * left - dz * side * 0.13, cz = az + dz * left + dx * side * 0.13;
        // four corners, each laid on the ground
        for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const x = cx + fx * v * LENGTH / 2 - fz * u * WIDTH / 2, z = cz + fz * v * LENGTH / 2 + fx * u * WIDTH / 2;
          pos.push(x, world.height(x, z) + 0.015, z);
          uv.push((u * side + 1) / 2, (v + 1) / 2);
        }
        const k = n * 4;
        idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        n++;
      }
      left -= len;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(idx);
    const m = new THREE.MeshLambertMaterial({ map: footTexture(), color: 0x6b5636, transparent: true, opacity: 0.62, depthWrite: false });
    m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4;
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.name = 'footprints';
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    this.count = n;
  }

  /** Metres from a point to the line of prints. */
  distance(x: number, z: number): number {
    let best = Infinity;
    for (const [px, pz] of this.path) best = Math.min(best, Math.hypot(px - x, pz - z));
    return best;
  }
}
