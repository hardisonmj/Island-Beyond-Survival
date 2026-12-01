// Gatherable resources lying in the world. Positions are seeded from the world layout, so a save
// only needs the ids that were picked up and when they grow back.

import * as THREE from 'three';
import { shoreZ } from '../world/Heightfield';
import { World } from '../world/World';
import { SECTOR, CLEARINGS } from '../world/WorldData';
import { mulberry32 } from '../util/noise';
import { rockGeometry } from '../world/VegetationGeometry';
import { palmFrondTexture, barkTexture } from '../world/Textures';
import type { ItemId } from '../config/Items';

export type NodeKind = 'stick' | 'stone' | 'frond' | 'coconut' | 'fiber';

export interface ResourceNode { id: number; kind: NodeKind; x: number; y: number; z: number; rot: number; s: number }

const KIND_ITEM: Record<NodeKind, ItemId> = { stick: 'stick', stone: 'stone', frond: 'frond', coconut: 'coconut', fiber: 'fiber' };

export class ResourceNodes {
  readonly group = new THREE.Group();
  readonly nodes: ResourceNode[] = [];
  private meshes = new Map<NodeKind, THREE.InstancedMesh>();
  /** node id -> game-clock second it respawns */
  private gone = new Map<number, number>();
  private grid = new Map<number, ResourceNode[]>();
  private m = new THREE.Matrix4();
  private byKind = new Map<NodeKind, ResourceNode[]>();
  /** Only nodes this close to the player are drawn: they are too small to see further away. */
  private drawRadius = 85;
  private lastX = Infinity;
  private lastZ = Infinity;
  private dirty = true;

  constructor(private world: World, palms: { x: number; z: number }[]) {
    this.group.name = 'resources';
    this.place(palms);
    this.build();
    this.refreshVisible(CLEARINGS[0].x, CLEARINGS[0].z); // the title screen looks at the crash camp
  }

  private ok(x: number, z: number): boolean {
    if (Math.abs(x) > SECTOR.half - 20 || Math.abs(z) > SECTOR.half - 20) return false;
    if (this.world.height(x, z) < 0.25 || this.world.normalSlope(x, z) > 0.9) return false;
    return true;
  }

  private push(kind: NodeKind, x: number, z: number, r: () => number, s = 1): void {
    if (!this.ok(x, z)) return;
    this.nodes.push({ id: this.nodes.length + 1, kind, x, y: this.world.height(x, z), z, rot: r() * Math.PI * 2, s: s * (0.85 + r() * 0.3) });
  }

  private place(palms: { x: number; z: number }[]): void {
    const r = mulberry32(2026);
    const scatter = (kind: NodeKind, spacing: number, rule: (inland: number, creek: number) => number) => {
      for (let z = -SECTOR.half; z < SECTOR.half; z += spacing) for (let x = -SECTOR.half; x < SECTOR.half; x += spacing) {
        const px = x + r() * spacing, pz = z + r() * spacing;
        const roll = r();
        if (roll < rule(shoreZ(px) - pz, this.world.creekDist(px, pz))) this.push(kind, px, pz, r);
      }
    };
    scatter('stick', 15, (inland) => (inland > 4 && inland < 50 ? 0.32 : inland > 90 ? 0.22 : 0.08));
    scatter('stone', 15, (inland, creek) => (creek < 7 ? 0.7 : inland > -2 && inland < 28 ? 0.3 : 0.03));
    scatter('fiber', 16, (inland) => (inland > 100 ? 0.16 : 0));
    for (const p of palms) {
      if (r() < 0.35) { const a = r() * 6.283, d = 1.5 + r() * 2; this.push('frond', p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, r); }
      if (r() < 0.3) { const a = r() * 6.283, d = 0.7 + r() * 1.5; this.push('coconut', p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, r); }
    }
    // a starter pile near the crash camp so the first minutes teach gathering
    const camp = CLEARINGS[0];
    const starter: [NodeKind, number][] = [['stick', 4], ['stone', 3], ['frond', 2], ['coconut', 2]];
    for (const [kind, n] of starter) for (let i = 0; i < n; i++) {
      const a = r() * 6.283, d = 4 + r() * 7;
      this.push(kind, camp.x + Math.cos(a) * d, camp.z + Math.sin(a) * d, r);
    }
    for (const n of this.nodes) {
      const k = this.key(n.x, n.z);
      let arr = this.grid.get(k);
      if (!arr) this.grid.set(k, (arr = []));
      arr.push(n);
    }
  }

  private key(x: number, z: number): number { return Math.floor(x / 10 + 100) * 1000 + Math.floor(z / 10 + 100); }

  private build(): void {
    const stickGeo = new THREE.CylinderGeometry(0.035, 0.05, 1.1, 6);
    stickGeo.rotateZ(Math.PI / 2);
    stickGeo.translate(0, 0.05, 0);
    const stoneGeo = rockGeometry(3);
    stoneGeo.scale(0.17, 0.17, 0.17);
    stoneGeo.translate(0, 0.06, 0);
    const frondGeo = new THREE.PlaneGeometry(0.9, 2.2, 1, 4);
    frondGeo.rotateX(-Math.PI / 2);
    const fp = frondGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < fp.count; i++) fp.setY(i, 0.04 + 0.08 * Math.sin((fp.getZ(i) / 2.2 + 0.5) * Math.PI));
    frondGeo.computeVertexNormals();
    const coconutGeo = new THREE.SphereGeometry(0.14, 10, 8);
    coconutGeo.scale(1, 0.85, 1.1);
    coconutGeo.translate(0, 0.11, 0);
    const fiberGeo = new THREE.TorusGeometry(0.22, 0.035, 5, 14);
    fiberGeo.rotateX(Math.PI / 2);
    fiberGeo.translate(0, 0.04, 0);

    const mats: Record<NodeKind, [THREE.BufferGeometry, THREE.Material]> = {
      stick: [stickGeo, new THREE.MeshLambertMaterial({ map: barkTexture('palm'), color: 0xc9b8a0 })],
      stone: [stoneGeo, new THREE.MeshStandardMaterial({ color: 0x8a847b, roughness: 0.9, flatShading: true })],
      frond: [frondGeo, new THREE.MeshLambertMaterial({ map: palmFrondTexture(), alphaTest: 0.45, side: THREE.DoubleSide, color: 0xc8b878 })],
      coconut: [coconutGeo, new THREE.MeshStandardMaterial({ color: 0x6b5a2c, roughness: 0.8 })],
      fiber: [fiberGeo, new THREE.MeshLambertMaterial({ color: 0x4d6b2a })],
    };
    for (const n of this.nodes) { if (!this.byKind.has(n.kind)) this.byKind.set(n.kind, []); this.byKind.get(n.kind)!.push(n); }
    for (const [kind, list] of this.byKind) {
      const [geo, mat] = mats[kind];
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      mesh.name = `res_${kind}`;
      mesh.castShadow = kind !== 'frond';
      mesh.receiveShadow = true;
      mesh.count = 0;
      mesh.frustumCulled = false; // only nodes around the player are written, see refreshVisible()
      this.meshes.set(kind, mesh);
      this.group.add(mesh);
    }
  }

  /** Rewrite each kind's instances with the available nodes inside the draw radius. */
  private refreshVisible(x: number, z: number): void {
    const r2 = this.drawRadius * this.drawRadius;
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), scl = new THREE.Vector3();
    for (const [kind, list] of this.byKind) {
      const mesh = this.meshes.get(kind)!;
      let i = 0;
      for (const n of list) {
        if (this.gone.has(n.id)) continue;
        const dx = n.x - x, dz = n.z - z;
        if (dx * dx + dz * dz > r2) continue;
        q.setFromAxisAngle(up, n.rot);
        this.m.compose(pos.set(n.x, n.y, n.z), q, scl.setScalar(n.s));
        mesh.setMatrixAt(i++, this.m);
      }
      mesh.count = i;
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.lastX = x; this.lastZ = z; this.dirty = false;
  }



  isAvailable(id: number): boolean { return !this.gone.has(id); }

  /** The best node to pick up: close and roughly in front of the player. */
  nearest(x: number, z: number, fx: number, fz: number, maxDist: number): ResourceNode | null {
    let best: ResourceNode | null = null, bestScore = Infinity;
    const ix = Math.floor(x / 10 + 100), iz = Math.floor(z / 10 + 100);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const arr = this.grid.get((ix + a) * 1000 + (iz + b));
      if (!arr) continue;
      for (const n of arr) {
        if (this.gone.has(n.id)) continue;
        const dx = n.x - x, dz = n.z - z;
        const d = Math.hypot(dx, dz);
        if (d > maxDist) continue;
        const facing = d > 0.01 ? (dx * fx + dz * fz) / d : 1;
        const score = d * (1.6 - facing * 0.6);
        if (score < bestScore) { bestScore = score; best = n; }
      }
    }
    return best;
  }

  collect(n: ResourceNode, clock: number, respawnSec: number): ItemId {
    this.gone.set(n.id, clock + respawnSec);
    this.dirty = true;
    return KIND_ITEM[n.kind];
  }

  /** Respawn grown-back nodes and keep the drawn set centred on the player (x, z). */
  update(clock: number, x: number, z: number): void {
    for (const [id, at] of this.gone) {
      if (clock >= at) { this.gone.delete(id); this.dirty = true; }
    }
    if (this.dirty || Math.hypot(x - this.lastX, z - this.lastZ) > 6) this.refreshVisible(x, z);
  }

  toJSON(): Record<number, number> { return Object.fromEntries(this.gone); }

  load(data: Record<string, number> | undefined): void {
    this.gone.clear();
    this.dirty = true;
    if (!data) return;
    for (const [k, v] of Object.entries(data)) {
      const n = this.nodes[Number(k) - 1];
      if (!n) continue;
      this.gone.set(n.id, v);
    }
  }

  counts(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const n of this.nodes) out[n.kind] = (out[n.kind] || 0) + 1;
    return out;
  }
}
