// Terrain rendering: the sector as 8×8 chunks (128 m) with two LOD levels each, plus a
// low-detail mesh for the rest of the island seen in the distance.
// Chunks are the unit of streaming: Phase 2 loads/unloads them as the island grows.

import * as THREE from 'three';
import { analyticHeight, farIslandHeight, shoreZ } from './Heightfield';
import { World } from './World';
import { SECTOR } from './WorldData';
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
  jungle: new THREE.Color(0x4a4a28),
  moss: new THREE.Color(0x3d4c23),
  rock: new THREE.Color(0x35322f),
  rockLight: new THREE.Color(0x4f4a44),
  mud: new THREE.Color(0x5a4f37),
};

const tmp = new THREE.Color();
/** Biome colour + detail-texture blend (sand, soil, rock) for a terrain point. */
export function surfaceAt(world: World, x: number, z: number, outColor: THREE.Color, outBlend: number[]): void {
  const h = world.height(x, z);
  const inland = shoreZ(x) - z;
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

  const rockT = clamp(smoothstep(0.55, 1.0, slope) + (h > 1 ? 0 : 0), 0, 1);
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
        float dS = texture2D(sandTex, vWXZ * 0.35).r;
        float dO = texture2D(soilTex, vWXZ * 0.16).r;
        // triplanar rock so cliff faces don't smear
        vec3 an = abs(normalize(vWN));
        an /= (an.x + an.y + an.z);
        float dR = texture2D(rockTex, vWP.xz * 0.11).r * an.y + texture2D(rockTex, vWP.zy * 0.11).r * an.x + texture2D(rockTex, vWP.xy * 0.11).r * an.z;
        float dL = texture2D(soilTex, vWXZ * 0.011).r;
        float dTot = dS * vBlend.x + dO * vBlend.y + dR * vBlend.z + 0.5 * max(0.0, 1.0 - vBlend.x - vBlend.y - vBlend.z);
        diffuseColor.rgb *= (0.55 + dTot * 0.9) * (0.86 + dL * 0.28);
      `);
  };
  mat.customProgramCacheKey = () => 'island-terrain-v2';
  return mat;
}

function buildChunkGeometry(world: World, x0: number, z0: number, segs: number): THREE.BufferGeometry {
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
  return g;
}

export class Terrain {
  readonly group = new THREE.Group();
  readonly chunks: THREE.LOD[] = [];
  private material = makeMaterial();

  constructor(world: World) {
    this.group.name = 'terrain';
    const n = SECTOR.size / CHUNK;
    for (let cj = 0; cj < n; cj++) {
      for (let ci = 0; ci < n; ci++) {
        const x0 = -SECTOR.half + ci * CHUNK, z0 = -SECTOR.half + cj * CHUNK;
        const lod = new THREE.LOD();
        lod.name = `chunk_${ci}_${cj}`;
        const hi = new THREE.Mesh(buildChunkGeometry(world, x0, z0, 64), this.material);
        const lo = new THREE.Mesh(buildChunkGeometry(world, x0, z0, 16), this.material);
        for (const m of [hi, lo]) { m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); }
        lod.addLevel(hi, 0);
        lod.addLevel(lo, 260);
        lod.matrixAutoUpdate = false;
        lod.updateMatrix();
        this.chunks.push(lod);
        this.group.add(lod);
      }
    }
    this.group.add(this.buildFarIsland());
  }

  setDetailDistance(d: number): void {
    for (const lod of this.chunks) lod.levels[1].distance = d;
  }

  /** The rest of the island (outside the playable sector) at low detail. */
  private buildFarIsland(): THREE.Mesh {
    const ox = SECTOR.worldOrigin.x, oz = SECTOR.worldOrigin.z;
    const minX = -3700 - ox, maxX = 3700 - ox, minZ = -2900 - oz, maxZ = 2900 - oz;
    const seg = 150;
    const pos: number[] = [], colors: number[] = [], idx: number[] = [];
    const col = new THREE.Color();
    const green = new THREE.Color(0x2f4421), greenDark = new THREE.Color(0x24361b);
    const rock = new THREE.Color(0x5a554e), sand = new THREE.Color(0xe6d9b8), seabed = new THREE.Color(0x4f5f55);
    for (let j = 0; j <= seg; j++) {
      for (let i = 0; i <= seg; i++) {
        const x = minX + (maxX - minX) * (i / seg), z = minZ + (maxZ - minZ) * (j / seg);
        const outside = Math.max(Math.abs(x) - SECTOR.half, Math.abs(z) - SECTOR.half, 0);
        const far = farIslandHeight(x + ox, z + oz);
        let h: number;
        if (outside <= 0) h = analyticHeight(x, z) - 3; // hidden under the detailed sector
        else h = THREE.MathUtils.lerp(analyticHeight(x, z), far, smoothstep(0, 400, outside));
        pos.push(x, h, z);
        if (h < -0.5) col.copy(seabed);
        else if (h < 3) col.copy(sand);
        else if (h > 520) col.copy(rock);
        else col.copy(green).lerp(greenDark, 0.5 + 0.5 * tint.noise(x * 0.003, z * 0.003)).lerp(rock, smoothstep(300, 520, h));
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
