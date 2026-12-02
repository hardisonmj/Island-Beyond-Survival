// Gatherable resources lying in the world. Positions are seeded from the world layout, so a save
// only needs the ids that were picked up and when they grow back.

import * as THREE from 'three';
import { World } from '../world/World';
import { SECTOR, SECTORS, CLEARINGS, type SectorDef } from '../world/WorldData';
import { mulberry32 } from '../util/noise';
import { rockGeometry } from '../world/VegetationGeometry';
import { palmFrondTexture, barkTexture } from '../world/Textures';
import type { ItemId } from '../config/Items';

export type NodeKind = 'stick' | 'stone' | 'frond' | 'coconut' | 'fiber';

export interface ResourceNode { id: number; kind: NodeKind; x: number; y: number; z: number; rot: number; s: number }

const KIND_ITEM: Record<NodeKind, ItemId> = { stick: 'stick', stone: 'stone', frond: 'frond', coconut: 'coconut', fiber: 'fiber' };

/** Node ids are stable per sector (saves store picked-up ids): Wreck Coast keeps 1, 2, 3 …; later sectors start at index × 1,000,000. */
const ID_BLOCK = 1_000_000;

export class ResourceNodes {
  readonly group = new THREE.Group();
  /** Nodes of every loaded sector. */
  readonly nodes: ResourceNode[] = [];
  private bySector = new Map<string, ResourceNode[]>();
  private meshes = new Map<NodeKind, THREE.InstancedMesh>();
  private capacity = new Map<NodeKind, number>();
  private assets!: Record<NodeKind, [THREE.BufferGeometry, THREE.Material]>;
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

  constructor(private world: World) {
    this.group.name = 'resources';
    this.assets = this.makeAssets();
  }

  /** Scatter a sector's nodes (palms = where its palm trees stand). Cheap enough to do in one go. */
  addSector(def: SectorDef, palms: { x: number; z: number }[]): void {
    if (this.bySector.has(def.id)) return;
    const index = SECTORS.findIndex((d) => d.id === def.id);
    const list: ResourceNode[] = [];
    this.bySector.set(def.id, list);
    this.place(def, index, palms, list);
    for (const n of list) {
      this.nodes.push(n);
      const k = this.key(n.x, n.z);
      let arr = this.grid.get(k);
      if (!arr) this.grid.set(k, (arr = []));
      arr.push(n);
      if (!this.byKind.has(n.kind)) this.byKind.set(n.kind, []);
      this.byKind.get(n.kind)!.push(n);
    }
    this.ensureMeshes();
    this.dirty = true;
    if (index === 0) this.refreshVisible(CLEARINGS[0].x, CLEARINGS[0].z); // the title screen looks at the crash camp
  }

  removeSector(def: SectorDef): void {
    const list = this.bySector.get(def.id);
    if (!list) return;
    const gone = new Set(list);
    this.bySector.delete(def.id);
    this.nodes.splice(0, this.nodes.length, ...this.nodes.filter((n) => !gone.has(n)));
    for (const [k, arr] of this.grid) { const f = arr.filter((n) => !gone.has(n)); if (f.length) this.grid.set(k, f); else this.grid.delete(k); }
    for (const [k, arr] of this.byKind) this.byKind.set(k, arr.filter((n) => !gone.has(n)));
    this.dirty = true;
  }

  private ok(def: SectorDef, x: number, z: number): boolean {
    if (Math.abs(x - def.ox) > SECTOR.half - 20 || Math.abs(z - def.oz) > SECTOR.half - 20) return false;
    if (this.world.height(x, z) < 0.25 || this.world.normalSlope(x, z) > 0.9) return false;
    return true;
  }

  private push(def: SectorDef, index: number, list: ResourceNode[], kind: NodeKind, x: number, z: number, r: () => number, s = 1): void {
    if (!this.ok(def, x, z)) return;
    list.push({ id: index * ID_BLOCK + list.length + 1, kind, x, y: this.world.height(x, z), z, rot: r() * Math.PI * 2, s: s * (0.85 + r() * 0.3) });
  }

  private place(def: SectorDef, index: number, palms: { x: number; z: number }[], list: ResourceNode[]): void {
    const r = mulberry32(2026 + index * 7919);
    const w = this.world;
    const scatter = (kind: NodeKind, spacing: number, rule: (inland: number, creek: number, x: number, z: number) => number) => {
      for (let z = -SECTOR.half; z < SECTOR.half; z += spacing) for (let x = -SECTOR.half; x < SECTOR.half; x += spacing) {
        const px = def.ox + x + r() * spacing, pz = def.oz + z + r() * spacing;
        const roll = r();
        if (roll < rule(w.inland(px, pz), w.creekDist(px, pz), px, pz)) this.push(def, index, list, kind, px, pz, r);
      }
    };
    if (def.id === 'palm-crescent') {
      scatter('stick', 15, (inland) => (inland > 4 && inland < 60 ? 0.3 : inland > 100 ? 0.22 : 0.08));
      scatter('stone', 15, (inland, _c, x, z) => (w.rockness(x, z) > 0.1 ? 0.55 : inland > -2 && inland < 28 ? 0.2 : 0.03));
      scatter('fiber', 16, (inland) => (inland > 110 ? 0.16 : 0));
    } else if (def.id === 'elder-grove') {
      // fallen branches and vines under the giants: the stock for the future treehouse
      scatter('stick', 14, () => 0.3);
      scatter('stone', 15, (_inland, creek) => (creek < 7 ? 0.7 : 0.03));
      scatter('fiber', 14, () => 0.2);
    } else {
      scatter('stick', 15, (inland) => (inland > 4 && inland < 50 ? 0.32 : inland > 90 ? 0.22 : 0.08));
      scatter('stone', 15, (inland, creek) => (creek < 7 ? 0.7 : inland > -2 && inland < 28 ? 0.3 : 0.03));
      scatter('fiber', 16, (inland) => (inland > 100 ? 0.16 : 0));
    }
    for (const p of palms) {
      if (r() < 0.35) { const a = r() * 6.283, d = 1.5 + r() * 2; this.push(def, index, list, 'frond', p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, r); }
      if (r() < 0.3) { const a = r() * 6.283, d = 0.7 + r() * 1.5; this.push(def, index, list, 'coconut', p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, r); }
    }
    if (def.id === 'wreck-coast') {
      // a starter pile near the crash camp so the first minutes teach gathering
      const camp = CLEARINGS[0];
      const starter: [NodeKind, number][] = [['stick', 4], ['stone', 3], ['frond', 2], ['coconut', 2]];
      for (const [kind, n] of starter) for (let i = 0; i < n; i++) {
        const a = r() * 6.283, d = 4 + r() * 7;
        this.push(def, index, list, kind, camp.x + Math.cos(a) * d, camp.z + Math.sin(a) * d, r);
      }
    }
  }

  private key(x: number, z: number): number { return Math.floor(x / 10 + 100) * 1000 + Math.floor(z / 10 + 100); }

  private makeAssets(): Record<NodeKind, [THREE.BufferGeometry, THREE.Material]> {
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
    return mats;
  }

  /** One instanced mesh per kind, sized for every node of that kind (recreated bigger when a sector adds more). */
  private ensureMeshes(): void {
    for (const [kind, list] of this.byKind) {
      const have = this.capacity.get(kind) ?? 0;
      if (list.length <= have) continue;
      const old = this.meshes.get(kind);
      if (old) { this.group.remove(old); old.dispose(); }
      const [geo, mat] = this.assets[kind];
      const cap = Math.ceil(list.length * 1.25);
      const mesh = new THREE.InstancedMesh(geo, mat, cap);
      mesh.name = `res_${kind}`;
      mesh.castShadow = kind !== 'frond';
      mesh.receiveShadow = true;
      mesh.count = 0;
      mesh.frustumCulled = false; // only nodes around the player are written, see refreshVisible()
      this.meshes.set(kind, mesh);
      this.capacity.set(kind, cap);
      this.group.add(mesh);
    }
  }

  /** Rewrite each kind's instances with the available nodes inside the draw radius. */
  private refreshVisible(x: number, z: number): void {
    const r2 = this.drawRadius * this.drawRadius;
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), scl = new THREE.Vector3();
    for (const [kind, list] of this.byKind) {
      const mesh = this.meshes.get(kind);
      if (!mesh) continue;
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
    for (const [k, v] of Object.entries(data)) this.gone.set(Number(k), v); // ids of unloaded sectors too: they regrow the same way
  }

  counts(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const n of this.nodes) out[n.kind] = (out[n.kind] || 0) + 1;
    return out;
  }
}
