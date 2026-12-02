// Procedural vegetation distribution over the handcrafted terrain (allowed by the directive:
// geography is authored, plant placement is rule-based and seeded so it's identical everywhere).
//
// Streaming / LOD design (mobile first), three tiers for trees:
//  • Far: every jungle tree exists as an impostor (two crossed cards showing a picture of its lite model,
//    baked once at start-up) inside 256 m cells; whole cells hide past view distance. Palms, rocks and the
//    Old Fig keep their lite model in the cells: palm trunks are too thin to survive as a small picture,
//    and the palm skyline is what the coast looks like.
//  • Mid: a pool of lite instances is rebuilt around the player (mid radius, per graphics preset).
//  • Near: a pool of full-detail instances is rebuilt around the player every few metres.
//    Trees in the near or mid pool are hidden in the cells (scaled to zero), so nothing draws twice.
//    Only the near pool casts shadows.
//  • Small plants (grass, ferns, bushes) exist only in the near pool.
//  • Density (graphics setting) thins plants by a stable per-plant rank, and colliders follow it.

import * as THREE from 'three';
import { shoreZ } from './Heightfield';
import { World } from './World';
import { SECTOR, CLEARINGS, LANDMARKS } from './WorldData';
import { Colliders } from './Colliders';
import { mulberry32, smoothstep } from '../util/noise';
import * as Geo from './VegetationGeometry';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { palmFrondTexture, leafClusterTexture, fernTexture, grassTexture, barkTexture } from './Textures';

const CELL = 256;
const NCELL = SECTOR.size / CELL;
const GRID = 32; // near-query grid

export const windUniforms = { uTime: { value: 0 }, uWind: { value: 1 } };

function windify<T extends THREE.Material>(mat: T, strength: number, pivotY = 0): T {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime;
    shader.uniforms.uWind = windUniforms.uWind;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
        #else
          vec2 ip = vec2(0.0);
        #endif
        float hgt = max(position.y - ${pivotY.toFixed(2)}, 0.0);
        float sway = sin(uTime * 1.3 + ip.x * 0.11 + ip.y * 0.07) * 0.6 + sin(uTime * 2.7 + ip.x * 0.8 + ip.y * 0.3) * 0.4;
        transformed.x += sway * uWind * ${strength.toFixed(4)} * hgt;
        transformed.z += cos(uTime * 1.1 + ip.y * 0.13) * uWind * ${(strength * 0.6).toFixed(4)} * hgt;`);
  };
  mat.customProgramCacheKey = () => `wind-${strength}-${pivotY}`;
  return mat;
}

interface Part { geo: THREE.BufferGeometry; mat: THREE.Material; shadow: boolean }
interface Spec { id: string; full: Part[]; lite?: Part[]; far?: Part[]; colliderR: number; colliderH: number; small: boolean; alwaysKeep: boolean }
interface ImpostorJob { rt: THREE.WebGLRenderTarget; parts: Part[]; halfW: number; y0: number; y1: number }
interface Placement { x: number; y: number; z: number; rot: number; s: number; rank: number; cell: number; idx: number }

interface CellBatch { center: THREE.Vector3; meshes: { mesh: THREE.InstancedMesh; spec: string }[] }
interface Pool { spec: Spec; meshes: THREE.InstancedMesh[]; capacity: number }

const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

function compose(p: Placement, out: THREE.Matrix4): THREE.Matrix4 {
  q4.setFromAxisAngle(UP, p.rot);
  s3.setScalar(p.s);
  p3.set(p.x, p.y, p.z);
  return out.compose(p3, q4, s3);
}

export class Vegetation {
  readonly group = new THREE.Group();
  private specs = new Map<string, Spec>();
  private placements = new Map<string, Placement[][]>(); // spec -> per cell
  private grid = new Map<string, Map<number, Placement[]>>(); // spec -> grid key -> placements
  private cells: CellBatch[] = [];
  private pools = new Map<string, Pool>();
  private midPools = new Map<string, Pool>();
  private hiddenInLite = new Map<Placement, string>();
  private impostorJobs: ImpostorJob[] = [];
  private density = 1;
  private nearRadius = 70;
  private midRadius = 150;
  private lastRefresh = new THREE.Vector3(1e9, 0, 1e9);
  readonly palmSpots: { x: number; z: number }[] = [];
  readonly treeSpots: { x: number; z: number }[] = [];

  constructor(private world: World, private colliders: Colliders) {
    this.group.name = 'vegetation';
    this.buildSpecs();
    this.place();
    this.buildCells();
    this.setDensity(1);
  }

  private leafMat(tex: THREE.Texture, wind: number, pivot = 0): THREE.Material {
    return windify(new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide }), wind, pivot);
  }

  private buildSpecs(): void {
    const palmBark = windify(new THREE.MeshLambertMaterial({ map: barkTexture('palm') }), 0.004, 3);
    const jungleBark = new THREE.MeshLambertMaterial({ map: barkTexture('jungle'), color: 0xc4b8a4 });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x5e5952, roughness: 0.92, flatShading: true });
    const frond = this.leafMat(palmFrondTexture(), 0.012, 6);
    const canopy = this.leafMat(leafClusterTexture('canopy'), 0.006, 8);
    const canopyDark = this.leafMat(leafClusterTexture('canopyDark'), 0.006, 8);
    const bush = this.leafMat(leafClusterTexture('bush'), 0.05);
    const fern = this.leafMat(fernTexture(), 0.06);
    const grass = this.leafMat(grassTexture(), 0.12);

    const add = (id: string, full: Part[], colliderR: number, colliderH: number, lite?: Part[], small = false, alwaysKeep = false) =>
      this.specs.set(id, { id, full, lite, colliderR, colliderH, small, alwaysKeep });
    for (let v = 0; v < 2; v++) {
      const p = Geo.palmGeometry(100 + v * 17), l = Geo.palmGeometry(100 + v * 17, true);
      const lite: Part[] = [{ geo: l.trunk!, mat: palmBark, shadow: false }, { geo: l.leaves!, mat: frond, shadow: false }];
      add(`palm${v}`, [{ geo: p.trunk!, mat: palmBark, shadow: true }, { geo: p.leaves!, mat: frond, shadow: true }], 0.3, p.height, lite);
    }
    for (let v = 0; v < 2; v++) {
      const t = Geo.jungleTreeGeometry(200 + v * 31), l = Geo.jungleTreeGeometry(200 + v * 31, 1, true);
      const leafMat = v ? canopyDark : canopy;
      const lite: Part[] = [{ geo: l.trunk!, mat: jungleBark, shadow: false }, { geo: l.leaves!, mat: leafMat, shadow: false }];
      add(`jungle${v}`, [{ geo: t.trunk!, mat: jungleBark, shadow: true }, { geo: t.leaves!, mat: leafMat, shadow: true }], t.trunkRadius, t.height, lite);
      this.specs.get(`jungle${v}`)!.far = this.makeImpostor(lite);
    }
    const fig = Geo.jungleTreeGeometry(777, 2.2), figL = Geo.jungleTreeGeometry(777, 2.2, true);
    add('giant', [{ geo: fig.trunk!, mat: jungleBark, shadow: true }, { geo: fig.leaves!, mat: canopyDark, shadow: true }], fig.trunkRadius, fig.height,
      [{ geo: figL.trunk!, mat: jungleBark, shadow: false }, { geo: figL.leaves!, mat: canopyDark, shadow: false }], false, true);
    const rock = Geo.rockGeometry(9);
    add('rock', [{ geo: rock, mat: rockMat, shadow: true }], 0.9, 1.2, [{ geo: rock, mat: rockMat, shadow: false }], false, true);
    add('bush', [{ geo: Geo.bushGeometry(5).leaves!, mat: bush, shadow: false }], 0, 0, undefined, true);
    add('fern', [{ geo: Geo.fernGeometry(6).leaves!, mat: fern, shadow: false }], 0, 0, undefined, true);
    add('grass', [{ geo: Geo.grassGeometry().leaves!, mat: grass, shadow: false }], 0, 0, undefined, true);
  }

  /** Two crossed cards textured with a side view of the lite model; the picture is drawn by bakeImpostors(). */
  private makeImpostor(lite: Part[]): Part[] {
    const box = new THREE.Box3();
    for (const p of lite) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox!); }
    const halfW = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z);
    const y0 = box.min.y, y1 = box.max.y;
    const rt = new THREE.WebGLRenderTarget(128, 256, { depthBuffer: true });
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    rt.texture.generateMipmaps = true;
    rt.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.impostorJobs.push({ rt, parts: lite, halfW, y0, y1 });
    const a = new THREE.PlaneGeometry(halfW * 2, y1 - y0);
    a.translate(0, (y0 + y1) / 2, 0);
    const b = a.clone().rotateY(Math.PI / 2);
    const geo = mergeGeometries([a, b])!;
    // Light the cards like a canopy seen from afar (from above), not like flat walls.
    const n = geo.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
    // Lower alpha cut-off: mipmapped alpha thins out with distance, which would leave gaps in the far canopy.
    const mat = new THREE.MeshLambertMaterial({ map: rt.texture, alphaTest: 0.3, side: THREE.DoubleSide });
    return [{ geo, mat, shadow: false }];
  }

  /** Draw each impostor's picture once. Call after the renderer exists (Game does this at start-up). */
  bakeImpostors(renderer: THREE.WebGLRenderer): void {
    const scene = new THREE.Scene();
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
    const prevTarget = renderer.getRenderTarget();
    const prevColor = renderer.getClearColor(new THREE.Color());
    const prevAlpha = renderer.getClearAlpha();
    const prevShadow = renderer.shadowMap.enabled;
    renderer.shadowMap.enabled = false;
    for (const job of this.impostorJobs) {
      scene.clear();
      for (const part of job.parts) {
        const src = part.mat as THREE.MeshLambertMaterial;
        // Unlit copy: the picture stores the albedo; the cards are lit by the scene like any other leaf.
        const mat = new THREE.MeshBasicMaterial({ map: src.map, color: src.color, alphaTest: src.alphaTest || 0, side: THREE.DoubleSide });
        scene.add(new THREE.Mesh(part.geo, mat));
      }
      cam.left = -job.halfW; cam.right = job.halfW; cam.bottom = job.y0; cam.top = job.y1;
      cam.position.set(0, 0, 200);
      cam.lookAt(0, 0, 0);
      cam.updateProjectionMatrix();
      renderer.setRenderTarget(job.rt);
      renderer.setClearColor(0x3d5230, 0); // leaf-coloured, fully transparent: no dark fringe when mipmapped
      renderer.clear();
      renderer.render(scene, cam);
      scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) (m.material as THREE.Material).dispose(); });
    }
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevColor, prevAlpha);
    renderer.shadowMap.enabled = prevShadow;
  }

  private cleared(x: number, z: number): boolean {
    for (const c of CLEARINGS) if ((x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r) return true;
    return false;
  }

  /** Jittered-grid scatter with a biome acceptance rule. */
  private scatter(spec: string, spacing: number, seed: number, rule: (x: number, z: number, h: number, inland: number, slope: number, creek: number) => number,
    scale: [number, number] = [0.8, 1.25], sink = 0.1): void {
    const r = mulberry32(seed);
    const lists: Placement[][] = Array.from({ length: NCELL * NCELL }, () => []);
    for (let z = -SECTOR.half + spacing / 2; z < SECTOR.half; z += spacing) {
      for (let x = -SECTOR.half + spacing / 2; x < SECTOR.half; x += spacing) {
        const px = x + (r() - 0.5) * spacing * 0.9, pz = z + (r() - 0.5) * spacing * 0.9;
        const roll = r();
        if (Math.abs(px) > SECTOR.half - 2 || Math.abs(pz) > SECTOR.half - 2) continue;
        if (this.cleared(px, pz)) continue;
        const h = this.world.height(px, pz);
        const p = rule(px, pz, h, shoreZ(px) - pz, this.world.normalSlope(px, pz), this.world.creekDist(px, pz));
        if (roll > p) continue;
        const ci = Math.min(NCELL - 1, Math.floor((px + SECTOR.half) / CELL));
        const cj = Math.min(NCELL - 1, Math.floor((pz + SECTOR.half) / CELL));
        const cell = cj * NCELL + ci;
        lists[cell].push({ x: px, y: h - sink, z: pz, rot: r() * Math.PI * 2, s: scale[0] + r() * (scale[1] - scale[0]), rank: 0, cell, idx: 0 });
      }
    }
    this.placements.set(spec, lists);
  }

  private place(): void {
    const dry = (h: number) => h > 0.5;
    this.scatter('palm0', 10, 1, (_x, _z, h, inland, slope, creek) => !dry(h) || slope > 0.6 || creek < 6 ? 0
      : inland < 12 ? 0 : inland < 40 ? 0.22 : inland < 115 ? 0.5 : 0.05, [0.85, 1.2]);
    this.scatter('palm1', 10, 2, (_x, _z, h, inland, slope, creek) => !dry(h) || slope > 0.6 || creek < 6 ? 0
      : inland < 18 ? 0 : inland < 120 ? 0.4 : 0.04, [0.8, 1.15]);
    const jungle = (_x: number, _z: number, h: number, inland: number, slope: number, creek: number) =>
      !dry(h) || slope > 0.85 || creek < 7 ? 0 : smoothstep(80, 150, inland) * 0.8;
    this.scatter('jungle0', 11, 3, jungle, [0.8, 1.3]);
    this.scatter('jungle1', 12, 4, jungle, [0.85, 1.35]);
    this.scatter('giant', 110, 5, (_x, _z, h, inland, slope, creek) => !dry(h) || slope > 0.5 || creek < 15 ? 0 : inland > 230 ? 0.35 : 0, [0.9, 1.1]);
    this.scatter('bush', 6, 6, (_x, _z, h, inland, slope, creek) => !dry(h) || slope > 0.9 || creek < 3 ? 0 : inland < 40 ? 0.04 : inland < 100 ? 0.4 : 0.55, [0.7, 1.4]);
    this.scatter('fern', 4.5, 7, (_x, _z, h, inland, slope, creek) => !dry(h) || slope > 1 ? 0 : creek < 3 ? 0 : creek < 16 ? 0.85 : inland > 95 ? 0.5 : 0, [0.7, 1.5], 0.05);
    this.scatter('grass', 3, 8, (x, _z, h, inland, slope) => !dry(h) || slope > 0.8 ? 0 : inland > 35 && inland < 115 ? 0.5 : x > 300 && inland > 8 ? 0.45 : 0, [0.7, 1.3], 0.02);
    this.scatter('rock', 13, 9, (x, _z, h, inland, slope, creek) => h < -6 ? 0 : x > 260 && inland < 40 ? 0.7 : creek < 9 ? 0.45 : slope > 0.6 ? 0.4 : inland < 30 && inland > -40 ? 0.08 : 0.02, [0.5, 2.2], 0.35);

    // the Old Fig landmark is authored, not scattered
    const fig = LANDMARKS.find((l) => l.id === 'fig-giant')!;
    const ci = Math.floor((fig.x + SECTOR.half) / CELL), cj = Math.floor((fig.z + SECTOR.half) / CELL);
    this.placements.get('giant')![cj * NCELL + ci].unshift({ x: fig.x, y: this.world.height(fig.x, fig.z) - 0.2, z: fig.z, rot: 0.6, s: 1.25, rank: 0, cell: cj * NCELL + ci, idx: 0 });

    // stable thinning rank + near-query grid
    const r = mulberry32(31337);
    for (const [id, lists] of this.placements) {
      const g = new Map<number, Placement[]>();
      for (const list of lists) list.forEach((p, i) => {
        p.idx = i;
        p.rank = r();
        const k = Math.floor((p.x + SECTOR.half) / GRID) * 1000 + Math.floor((p.z + SECTOR.half) / GRID);
        let a = g.get(k);
        if (!a) g.set(k, (a = []));
        a.push(p);
      });
      this.grid.set(id, g);
    }
    for (const k of ['palm0', 'palm1']) for (const l of this.placements.get(k)!) for (const p of l) this.palmSpots.push({ x: p.x, z: p.z });
    for (const k of ['jungle0', 'jungle1', 'giant']) for (const l of this.placements.get(k)!) for (const p of l) this.treeSpots.push({ x: p.x, z: p.z });
  }

  private kept(spec: Spec, p: Placement): boolean { return spec.alwaysKeep || p.rank < this.density; }

  private buildCells(): void {
    for (let cj = 0; cj < NCELL; cj++) for (let ci = 0; ci < NCELL; ci++) {
      const idx = cj * NCELL + ci;
      const batch: CellBatch = { center: new THREE.Vector3(-SECTOR.half + (ci + 0.5) * CELL, 0, -SECTOR.half + (cj + 0.5) * CELL), meshes: [] };
      for (const [id, spec] of this.specs) {
        const cellParts = spec.far ?? spec.lite;
        if (!cellParts) continue;
        const list = this.placements.get(id)![idx];
        if (!list.length) continue;
        for (const part of cellParts) {
          const mesh = new THREE.InstancedMesh(part.geo, part.mat, list.length);
          mesh.name = `veg_${id}_${spec.far ? 'far' : 'lite'}_${ci}_${cj}`;
          mesh.receiveShadow = true;
          batch.meshes.push({ mesh, spec: id });
          this.group.add(mesh);
        }
      }
      this.cells.push(batch);
    }
    for (const [id, spec] of this.specs) {
      const meshes = spec.full.map((part) => this.makePoolMesh(id, part, 64));
      this.pools.set(id, { spec, meshes, capacity: 64 });
      if (spec.far && spec.lite) {
        const mid = spec.lite.map((part) => this.makePoolMesh(id, part, 256, 'mid'));
        this.midPools.set(id, { spec, meshes: mid, capacity: 256 });
      }
    }
  }

  private makePoolMesh(id: string, part: Part, capacity: number, tier: 'near' | 'mid' = 'near'): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(part.geo, part.mat, capacity);
    mesh.name = `veg_${id}_${tier}`;
    mesh.count = 0;
    mesh.castShadow = part.shadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false; // the pool always surrounds the player
    const mat = part.mat as THREE.MeshLambertMaterial;
    if (part.shadow && mat.map && mat.alphaTest) mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: mat.map, alphaTest: 0.45 });
    this.group.add(mesh);
    return mesh;
  }

  /** Rewrite all lite cell matrices from scratch (after density changes). */
  private rebuildLite(): void {
    this.hiddenInLite.clear();
    this.cells.forEach((cell, idx) => {
      for (const { mesh, spec } of cell.meshes) {
        const s = this.specs.get(spec)!;
        const list = this.placements.get(spec)![idx];
        list.forEach((p, i) => mesh.setMatrixAt(i, this.kept(s, p) ? compose(p, m4) : ZERO));
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
      }
    });
  }

  private setLite(spec: string, p: Placement, visible: boolean, touched: Set<THREE.InstancedMesh>): void {
    for (const { mesh, spec: s } of this.cells[p.cell].meshes) {
      if (s !== spec) continue;
      mesh.setMatrixAt(p.idx, visible ? compose(p, m4) : ZERO);
      touched.add(mesh);
    }
  }

  /** Placements of a spec within [r0, r1) metres of (x, z) that survive the density setting. */
  private within(id: string, spec: Spec, x: number, z: number, r0: number, r1: number): Placement[] {
    const g = this.grid.get(id)!;
    const found: Placement[] = [];
    const gx0 = Math.floor((x - r1 + SECTOR.half) / GRID), gx1 = Math.floor((x + r1 + SECTOR.half) / GRID);
    const gz0 = Math.floor((z - r1 + SECTOR.half) / GRID), gz1 = Math.floor((z + r1 + SECTOR.half) / GRID);
    for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
      const a = g.get(gx * 1000 + gz);
      if (!a) continue;
      for (const p of a) {
        if (!this.kept(spec, p)) continue;
        const d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (d2 < r1 * r1 && d2 >= r0 * r0) found.push(p);
      }
    }
    return found;
  }

  /** Write placements into a pool, growing it if needed. */
  private fillPool(id: string, pool: Pool, parts: Part[], found: Placement[], tier: 'near' | 'mid'): void {
    if (found.length > pool.capacity) {
      const cap = Math.ceil(found.length * 1.3);
      pool.meshes.forEach((m) => { this.group.remove(m); m.dispose(); });
      pool.meshes = parts.map((part) => this.makePoolMesh(id, part, cap, tier));
      pool.capacity = cap;
    }
    for (const mesh of pool.meshes) {
      found.forEach((p, i) => mesh.setMatrixAt(i, compose(p, m4)));
      mesh.count = found.length;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Fill the near (full detail) and mid (lite) pools around (x, z) and hide those trees in the cells. */
  private refreshNear(x: number, z: number): void {
    this.lastRefresh.set(x, 0, z);
    const R = this.nearRadius;
    const hide = new Map<Placement, string>();
    for (const [id, pool] of this.pools) {
      const spec = pool.spec;
      const radius = id === 'grass' ? R * 0.7 : R;
      const near = this.within(id, spec, x, z, 0, radius);
      this.fillPool(id, pool, spec.full, near, 'near');
      if (spec.lite) for (const p of near) hide.set(p, id);
      const mid = this.midPools.get(id);
      if (mid && spec.lite) {
        const ring = this.within(id, spec, x, z, radius, Math.max(radius, this.midRadius));
        this.fillPool(id, mid, spec.lite, ring, 'mid');
        for (const p of ring) hide.set(p, id);
      }
    }
    const touched = new Set<THREE.InstancedMesh>();
    for (const [p, id] of this.hiddenInLite) if (!hide.has(p)) this.setLite(id, p, true, touched);
    for (const [p, id] of hide) if (!this.hiddenInLite.has(p)) this.setLite(id, p, false, touched);
    for (const m of touched) m.instanceMatrix.needsUpdate = true;
    this.hiddenInLite = hide;
  }

  /** Density 0.3 … 1.0 of the full plant count; near and mid radius in metres. Colliders follow what's visible. */
  setDensity(d: number, nearRadius = this.nearRadius, midRadius = this.midRadius): void {
    this.density = d;
    this.nearRadius = nearRadius;
    this.midRadius = midRadius;
    this.rebuildLite();
    this.lastRefresh.set(1e9, 0, 1e9);
    this.colliders.removeTag('vegetation');
    for (const [id, spec] of this.specs) {
      if (spec.colliderR <= 0) continue;
      for (const list of this.placements.get(id)!) for (const p of list) {
        if (!this.kept(spec, p)) continue;
        const r = spec.colliderR * p.s;
        this.colliders.add({ x: p.x, z: p.z, r, y0: p.y - 1, y1: p.y + (id === 'rock' ? 1.1 * p.s : spec.colliderH * p.s), tag: 'vegetation' });
      }
    }
  }

  getDensity(): number { return this.density; }

  update(focus: THREE.Vector3, cam: THREE.Vector3, viewDistance: number, time: number): void {
    windUniforms.uTime.value = time;
    if ((focus.x - this.lastRefresh.x) ** 2 + (focus.z - this.lastRefresh.z) ** 2 > 64) this.refreshNear(focus.x, focus.z);
    const lim = viewDistance + CELL * 0.71;
    for (const c of this.cells) {
      const vis = Math.hypot(c.center.x - cam.x, c.center.z - cam.z) < lim;
      for (const { mesh } of c.meshes) mesh.visible = vis;
    }
  }

  stats(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [id, spec] of this.specs) {
      let n = 0;
      for (const list of this.placements.get(id)!) for (const p of list) if (this.kept(spec, p)) n++;
      out[id] = n;
    }
    for (const [id, pool] of this.pools) out[`${id}_near`] = pool.meshes[0]?.count ?? 0;
    for (const [id, pool] of this.midPools) out[`${id}_mid`] = pool.meshes[0]?.count ?? 0;
    return out;
  }
}
