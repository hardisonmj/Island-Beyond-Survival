// Terrain rendering: the sector as 8×8 chunks (128 m) with two LOD levels each, plus a
// low-detail mesh for the rest of the island seen in the distance.
// Chunks are the unit of streaming: Phase 2 loads/unloads them as the island grows.

import * as THREE from 'three';
import { farIslandHeight } from './Heightfield';
import { World } from './World';
import { SECTOR, SECTORS, type SectorDef } from './WorldData';
import { SliceQueue, type Job } from '../util/SliceQueue';
import { sandDetail, soilDetail, rockDetail } from './Textures';
import { Simplex2D, smoothstep, clamp } from '../util/noise';

const CHUNK = 128;
const tint = new Simplex2D(77);

const C = {
  sandDry: new THREE.Color(0xeee3c8),
  sandWarm: new THREE.Color(0xe2d2ae),
  sandWet: new THREE.Color(0xb9a37b),
  sandUnder: new THREE.Color(0xd9c9a2),
  deep: new THREE.Color(0x5f6e60),
  grassSand: new THREE.Color(0xa8a26a),
  grass: new THREE.Color(0x6c8a3a),
  jungle: new THREE.Color(0x66593a),
  moss: new THREE.Color(0x51602f),
  rock: new THREE.Color(0x35322f),
  rockLight: new THREE.Color(0x4f4a44),
  mud: new THREE.Color(0x5a4f37),
};

const tmp = new THREE.Color();
/** Biome colour + detail-texture blend (sand, soil, rock) for a terrain point. */
export function surfaceAt(world: World, x: number, z: number, outColor: THREE.Color, outBlend: number[]): void {
  const h = world.height(x, z);
  const inland = world.inland(x, z);
  const slope = world.normalSlope(x, z);
  const creek = world.creekDist(x, z);
  const n = tint.noise(x * 0.03, z * 0.03);
  const n2 = tint.noise(x * 0.008 + 50, z * 0.008);
  let sand = 0, soil = 0, rock = 0;

  if (h < 0) {
    const depth = -h;
    outColor.copy(C.sandUnder).lerp(C.deep, smoothstep(0.5, 14, depth));
    sand = 1;
  } else if (inland < 9 && h < 0.7) {
    outColor.copy(C.sandWet).lerp(C.sandDry, smoothstep(0.2, 0.7, h));
    sand = 1;
  } else if (inland < 42) {
    outColor.copy(C.sandDry).lerp(C.sandWarm, 0.5 + 0.5 * n);
    sand = 1;
  } else if (inland < 95) {
    const t = smoothstep(42, 95, inland + n * 12);
    outColor.copy(C.sandWarm).lerp(C.grassSand, smoothstep(0, 0.5, t)).lerp(C.grass, smoothstep(0.5, 1, t));
    sand = 1 - t; soil = t;
  } else {
    const t = smoothstep(95, 170, inland);
    outColor.copy(C.grass).lerp(C.jungle, t);
    outColor.lerp(C.moss, 0.35 + 0.35 * n2);
    soil = 1;
  }

  if (creek < 7 && h > -0.5) {
    const t = 1 - smoothstep(2.5, 7, creek);
    outColor.lerp(C.mud, t * 0.8);
  }

  const rockT = clamp(Math.max(smoothstep(0.55, 1.0, slope), world.rockness(x, z) * 0.95), 0, 1);
  if (rockT > 0) {
    tmp.copy(C.rock).lerp(C.rockLight, 0.5 + 0.5 * n);
    outColor.lerp(tmp, rockT);
    const keep = 1 - rockT;
    sand *= keep; soil *= keep; rock = rockT;
  }
  outBlend[0] = sand; outBlend[1] = soil; outBlend[2] = rock;
}

function makeMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const uniforms = {
    sandTex: { value: sandDetail() },
    soilTex: { value: soilDetail() },
    rockTex: { value: rockDetail() },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aBlend;\nvarying vec3 vBlend;\nvarying vec3 vWP;\nvarying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBlend = aBlend;\nvWP = (modelMatrix * vec4(position, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * normal);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D sandTex;\nuniform sampler2D soilTex;\nuniform sampler2D rockTex;\nvarying vec3 vBlend;\nvarying vec3 vWP;\nvarying vec3 vWN;')
      .replace('#include <map_fragment>', `
        vec2 vWXZ = vWP.xz;
        vec3 tS = texture2D(sandTex, vWXZ * 0.35).rgb;
        vec3 tO = texture2D(soilTex, vWXZ * 0.3).rgb;
        float dS = tS.r, dO = tO.r;
        // triplanar rock so cliff faces don't smear
        vec3 an = abs(normalize(vWN));
        an /= (an.x + an.y + an.z);
        vec3 rY = texture2D(rockTex, vWP.xz * 0.11).rgb, rX = texture2D(rockTex, vWP.zy * 0.11).rgb, rZ = texture2D(rockTex, vWP.xy * 0.11).rgb;
        float dR = rY.r * an.y + rX.r * an.x + rZ.r * an.z;
        float dL = texture2D(soilTex, vWXZ * 0.011).r;
        float dTot = dS * vBlend.x + dO * vBlend.y + dR * vBlend.z + 0.5 * max(0.0, 1.0 - vBlend.x - vBlend.y - vBlend.z);
        diffuseColor.rgb *= (0.55 + dTot * 0.9) * (0.86 + dL * 0.28);
        // relief: the slope stored beside each height, turned to world space (ripples fade out in patches)
        vec2 gG = (tS.gb - 0.5) * vBlend.x * (0.35 + dL * 1.3) + (tO.gb - 0.5) * vBlend.y * 1.5;
        vec3 relief = vec3(gG.x, 0.0, gG.y) + vBlend.z * 2.2 * (
          vec3(rY.g - 0.5, 0.0, rY.b - 0.5) * an.y + vec3(0.0, rX.b - 0.5, rX.g - 0.5) * an.x + vec3(rZ.g - 0.5, rZ.b - 0.5, 0.0) * an.z);
        // sand the sea keeps wet is smooth and shines
        float wet = vBlend.x * (1.0 - smoothstep(0.25, 0.75, vWP.y));
        relief *= 1.0 - 0.8 * wet;
      `)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.28, wet);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal - (viewMatrix * vec4(relief, 0.0)).xyz * 1.1);');
  };
  mat.customProgramCacheKey = () => 'island-terrain-v3';
  return mat;
}

/** Builds one chunk's mesh; yields every few rows so the caller can spread the work over frames. */
function* buildChunkGeometry(world: World, x0: number, z0: number, segs: number, out: { geo: THREE.BufferGeometry | null }): Job {
  const vertsPerSide = segs + 1;
  const step = CHUNK / segs;
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const blends: number[] = [];
  const indices: number[] = [];
  const col = new THREE.Color();
  const bl = [0, 0, 0];
  const e = SECTOR.gridStep;

  for (let j = 0; j < vertsPerSide; j++) {
    for (let i = 0; i < vertsPerSide; i++) {
      const x = x0 + i * step, z = z0 + j * step;
      const h = world.height(x, z);
      positions.push(x, h, z);
      const nx = world.height(x - e, z) - world.height(x + e, z);
      const nz = world.height(x, z - e) - world.height(x, z + e);
      const len = Math.hypot(nx, 2 * e, nz);
      normals.push(nx / len, (2 * e) / len, nz / len);
      surfaceAt(world, x, z, col, bl);
      colors.push(col.r, col.g, col.b);
      blends.push(bl[0], bl[1], bl[2]);
    }
    if (j % 4 === 3) yield;
  }
  for (let j = 0; j < segs; j++) {
    for (let i = 0; i < segs; i++) {
      const a = j * vertsPerSide + i, b = a + 1, c = a + vertsPerSide, d = c + 1;
      indices.push(a, c, b, b, c, d); // split matches Heightfield.gridAt
    }
  }
  // Skirts hide cracks between neighbouring chunks at different LODs.
  const ring: number[] = [];
  for (let i = 0; i < segs; i++) ring.push(i);
  for (let j = 0; j < segs; j++) ring.push(j * vertsPerSide + segs);
  for (let i = segs; i > 0; i--) ring.push(segs * vertsPerSide + i);
  for (let j = segs; j > 0; j--) ring.push(j * vertsPerSide);
  const base = positions.length / 3;
  ring.forEach((vi, k) => {
    positions.push(positions[vi * 3], positions[vi * 3 + 1] - 4, positions[vi * 3 + 2]);
    normals.push(normals[vi * 3], normals[vi * 3 + 1], normals[vi * 3 + 2]);
    colors.push(colors[vi * 3], colors[vi * 3 + 1], colors[vi * 3 + 2]);
    blends.push(blends[vi * 3], blends[vi * 3 + 1], blends[vi * 3 + 2]);
    void k;
  });
  for (let k = 0; k < ring.length; k++) {
    const p = ring[k], q = ring[(k + 1) % ring.length];
    const p2 = base + k, q2 = base + ((k + 1) % ring.length);
    indices.push(p, q, p2, q, q2, p2, p, p2, q, q, p2, q2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('aBlend', new THREE.Float32BufferAttribute(blends, 3));
  g.setIndex(indices);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  out.geo = g;
}

interface SectorMeshes { group: THREE.Group; lods: THREE.LOD[]; done: boolean }

export class Terrain {
  readonly group = new THREE.Group();
  /** Every built chunk of every loaded sector. */
  readonly chunks: THREE.LOD[] = [];
  private material = makeMaterial();
  private sectors = new Map<string, SectorMeshes>();
  private detailDistance = 260;
  private far!: THREE.Mesh;
  private farGrid = { minX: 0, minZ: 0, seg: 150, stepX: 0, stepZ: 0 };

  /** `queue` takes the chunk-building work of sectors that stream in later. */
  constructor(private world: World, private queue: SliceQueue) {
    this.group.name = 'terrain';
    this.far = this.buildFarIsland();
    this.group.add(this.far);
    // the sector the player starts in is built right away; the others as they load
    for (const id of world.loadedIds()) this.addSector(SECTORS.find((d) => d.id === id)!, true);
  }

  /** Build a sector's chunks: immediately (start-up) or a few milliseconds per frame (streaming). */
  addSector(def: SectorDef, now = false): void {
    if (this.sectors.has(def.id)) return;
    const rec: SectorMeshes = { group: new THREE.Group(), lods: [], done: false };
    rec.group.name = `terrain_${def.id}`;
    this.sectors.set(def.id, rec);
    this.group.add(rec.group);
    const job = this.buildSector(def, rec);
    if (now) { for (const _ of job) void _; this.finishSector(def, rec); } else this.queue.add(`terrain:${def.id}`, job, () => this.finishSector(def, rec));
  }

  private *buildSector(def: SectorDef, rec: SectorMeshes): Job {
    const n = SECTOR.size / CHUNK;
    for (let cj = 0; cj < n; cj++) {
      for (let ci = 0; ci < n; ci++) {
        const x0 = def.ox - SECTOR.half + ci * CHUNK, z0 = def.oz - SECTOR.half + cj * CHUNK;
        const hiG = { geo: null as THREE.BufferGeometry | null }, loG = { geo: null as THREE.BufferGeometry | null };
        yield* buildChunkGeometry(this.world, x0, z0, 64, hiG);
        yield* buildChunkGeometry(this.world, x0, z0, 16, loG);
        if (!this.sectors.has(def.id)) return; // released while building
        const lod = new THREE.LOD();
        lod.name = `chunk_${def.id}_${ci}_${cj}`;
        const hi = new THREE.Mesh(hiG.geo!, this.material);
        const lo = new THREE.Mesh(loG.geo!, this.material);
        // The geometry is in game coordinates, but THREE.LOD measures its distance to its own position: put that at the
        // chunk centre (and shift the meshes back by the same amount) so detail follows the player, not the world origin.
        const cx = x0 + CHUNK / 2, cz = z0 + CHUNK / 2;
        for (const m of [hi, lo]) { m.receiveShadow = true; m.matrixAutoUpdate = false; m.position.set(-cx, 0, -cz); m.updateMatrix(); }
        lod.addLevel(hi, 0);
        lod.addLevel(lo, this.detailDistance);
        lod.matrixAutoUpdate = false;
        lod.position.set(cx, 0, cz);
        lod.updateMatrix();
        rec.lods.push(lod);
        this.chunks.push(lod);
        rec.group.add(lod);
      }
    }
  }

  private finishSector(def: SectorDef, rec: SectorMeshes): void {
    rec.done = true;
    this.updateFar(def);
  }

  /** Release a sector's meshes and GPU buffers. */
  removeSector(def: SectorDef): void {
    const rec = this.sectors.get(def.id);
    if (!rec) return;
    this.queue.cancel(`terrain:${def.id}`);
    this.sectors.delete(def.id);
    this.group.remove(rec.group);
    for (const lod of rec.lods) {
      for (const l of lod.levels) (l.object as THREE.Mesh).geometry.dispose();
      const k = this.chunks.indexOf(lod);
      if (k >= 0) this.chunks.splice(k, 1);
    }
    this.updateFar(def);
  }

  setDetailDistance(d: number): void {
    this.detailDistance = d;
    for (const lod of this.chunks) lod.levels[1].distance = d;
  }

  /**
   * Skip chunks the fog has already swallowed: FogExp2 is ~98% opaque at 1.6x the view distance, so nothing visible is lost
   * (the far-island mesh underneath carries the horizon). Keeps draw calls flat when several sectors are loaded.
   */
  cull(cam: THREE.Vector3, viewDistance: number): void {
    const r = viewDistance * 1.6 + CHUNK * 0.71;
    const r2 = r * r;
    for (const lod of this.chunks) {
      const dx = lod.position.x - cam.x, dz = lod.position.z - cam.z;
      lod.visible = dx * dx + dz * dz < r2;
    }
  }

  builtSectors(): string[] { return [...this.sectors].filter(([, r]) => r.done).map(([id]) => id); }

  // ---- the rest of the island, low detail -----------------------------------------------------------

  /** Height of the far mesh at a game-coordinate point, and what it should be while detailed terrain covers it. */
  private farHeight(x: number, z: number): number {
    const def = this.world.sectorAt(x, z);
    const outside = Math.max(Math.abs(x - def.ox) - SECTOR.half, Math.abs(z - def.oz) - SECTOR.half, 0);
    if (outside <= 0) {
      // inside a sector: the authored shape is the distant picture; hidden under the real terrain once it is built
      const h = this.world.height(x, z);
      return this.sectors.get(def.id)?.done ? h - 3 : h;
    }
    const far = farIslandHeight(x + SECTOR.worldOrigin.x, z + SECTOR.worldOrigin.z);
    return THREE.MathUtils.lerp(this.world.height(x, z), far, smoothstep(0, 400, outside));
  }

  private farColor(h: number, x: number, z: number, col: THREE.Color): void {
    const green = FAR.green, greenDark = FAR.greenDark;
    if (h < -0.5) col.copy(FAR.seabed);
    else if (h < 3) col.copy(FAR.sand);
    else if (h > 520) col.copy(FAR.rock);
    else col.copy(green).lerp(greenDark, 0.5 + 0.5 * tint.noise(x * 0.003, z * 0.003)).lerp(FAR.rock, smoothstep(300, 520, h));
  }

  /** Re-lower or raise the far mesh under one sector after it was built or released. */
  private updateFar(def: SectorDef): void {
    const g = this.far.geometry, pos = g.getAttribute('position') as THREE.BufferAttribute, colA = g.getAttribute('color') as THREE.BufferAttribute;
    const { minX, minZ, seg, stepX, stepZ } = this.farGrid;
    const col = new THREE.Color();
    const i0 = Math.max(0, Math.floor((def.ox - SECTOR.half - minX) / stepX)), i1 = Math.min(seg, Math.ceil((def.ox + SECTOR.half - minX) / stepX));
    const j0 = Math.max(0, Math.floor((def.oz - SECTOR.half - minZ) / stepZ)), j1 = Math.min(seg, Math.ceil((def.oz + SECTOR.half - minZ) / stepZ));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = minX + i * stepX, z = minZ + j * stepZ, k = j * (seg + 1) + i;
      const h = this.farHeight(x, z);
      pos.setY(k, h);
      this.farColor(h, x, z, col);
      colA.setXYZ(k, col.r, col.g, col.b);
    }
    pos.needsUpdate = true; colA.needsUpdate = true;
    g.computeVertexNormals();
  }

  /** The rest of the island (outside the detailed sectors) at low detail. */
  private buildFarIsland(): THREE.Mesh {
    const ox = SECTOR.worldOrigin.x, oz = SECTOR.worldOrigin.z;
    const minX = -3700 - ox, maxX = 3700 - ox, minZ = -2900 - oz, maxZ = 2900 - oz;
    const seg = 150;
    this.farGrid = { minX, minZ, seg, stepX: (maxX - minX) / seg, stepZ: (maxZ - minZ) / seg };
    const pos: number[] = [], colors: number[] = [], idx: number[] = [];
    const col = new THREE.Color();
    for (let j = 0; j <= seg; j++) {
      for (let i = 0; i <= seg; i++) {
        const x = minX + (maxX - minX) * (i / seg), z = minZ + (maxZ - minZ) * (j / seg);
        const h = this.farHeight(x, z);
        pos.push(x, h, z);
        this.farColor(h, x, z, col);
        colors.push(col.r, col.g, col.b);
      }
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    // distant land reads through the haze: Mount Tamarau stays visible from the coast
    mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', `
        #ifdef USE_FOG
          float fogF = 1.0 - exp(-fogDensity * fogDensity * 0.02 * vFogDepth * vFogDepth);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, clamp(fogF + 0.25, 0.0, 0.92));
        #endif`);
    };
    mat.customProgramCacheKey = () => 'far-island-v1';
    const m = new THREE.Mesh(g, mat);
    m.name = 'far-island';
    m.matrixAutoUpdate = false;
    return m;
  }
}

const FAR = {
  green: new THREE.Color(0x2f4421), greenDark: new THREE.Color(0x24361b),
  rock: new THREE.Color(0x5a554e), sand: new THREE.Color(0xe6d9b8), seabed: new THREE.Color(0x4f5f55),
};
