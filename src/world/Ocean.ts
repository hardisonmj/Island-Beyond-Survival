// Ocean: one shader-driven surface that follows the camera. Depth comes from the baked
// heightfield, so the lagoon is turquoise, the reef breaks white and deep water goes navy.
// Kahu Creek gets its own flowing ribbon (CreekWater).

import * as THREE from 'three';
import { CREEK_PATH, smoothPath } from './Heightfield';
import { World } from './World';
import { SECTOR, SECTORS, ELDER_CREEK, type SectorDef } from './WorldData';
import { SliceQueue, type Job } from '../util/SliceQueue';

export interface OceanLighting {
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  zenith: THREE.Color;
  horizon: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
}

const vertex = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uDepthTex;
  uniform vec2 uDepthOrigin;
  uniform vec2 uDepthSpan;
  uniform float uWaveScale;
  varying vec3 vWorld;
  varying float vDepth;
  varying float vWash;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vec2 uv = (w.xz - uDepthOrigin) / uDepthSpan;
    float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
    float depth = mix(25.0, texture2D(uDepthTex, clamp(uv, 0.0, 1.0)).r * 25.0, inside);
    float swellAmp = uWaveScale * smoothstep(0.0, 6.0, depth);
    w.y += swellAmp * (0.35 * sin(dot(w.xz, vec2(0.031, 0.052)) + uTime * 0.9)
                    + 0.22 * sin(dot(w.xz, vec2(-0.047, 0.029)) + uTime * 1.3)
                    + 0.12 * sin(dot(w.xz, vec2(0.083, -0.061)) + uTime * 1.9));
    // Swash: near the shore the water edge runs up the beach and back, staggered along the coast.
    float phase = uTime * 0.75 + dot(w.xz, vec2(0.045, 0.021));
    float wash = 0.5 + 0.5 * sin(phase);
    wash = wash * wash; // quick run-up, slower draw-back
    w.y += uWaveScale * 0.16 * (1.0 - smoothstep(0.0, 1.6, depth)) * wash;
    vWash = wash;
    vWorld = w.xyz;
    vDepth = depth;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const fragment = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uDetail;
  varying vec3 vWorld;
  varying float vDepth;
  varying float vWash;

  vec2 waveGrad(vec2 p, float t) {
    vec2 g = vec2(0.0);
    // sum of directional waves: gradient of height
    vec2 d1 = normalize(vec2(0.6, 1.0));  float k1 = 0.21; g += d1 * k1 * 0.10 * cos(dot(p, d1) * k1 + t * 1.4);
    vec2 d2 = normalize(vec2(-0.8, 0.5)); float k2 = 0.37; g += d2 * k2 * 0.06 * cos(dot(p, d2) * k2 + t * 1.9);
    vec2 d3 = normalize(vec2(0.2, -1.0)); float k3 = 0.71; g += d3 * k3 * 0.035 * cos(dot(p, d3) * k3 + t * 2.6);
    vec2 d4 = normalize(vec2(1.0, 0.1));  float k4 = 1.37; g += d4 * k4 * 0.02 * cos(dot(p, d4) * k4 + t * 3.4) * uDetail;
    vec2 d5 = normalize(vec2(-0.3, -0.9)); float k5 = 2.9; g += d5 * k5 * 0.009 * cos(dot(p, d5) * k5 + t * 4.7) * uDetail;
    vec2 d6 = normalize(vec2(0.9, -0.6)); float k6 = 5.3; g += d6 * k6 * 0.004 * cos(dot(p, d6) * k6 + t * 6.1) * uDetail;
    return g;
  }

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }

  void main() {
    vec3 V = normalize(cameraPosition - vWorld);
    float dist = length(cameraPosition - vWorld);
    vec2 g = waveGrad(vWorld.xz, uTime);
    float calm = mix(0.35, 1.0, smoothstep(0.0, 4.0, vDepth));
    vec3 N = normalize(vec3(-g.x * calm, 1.0, -g.y * calm));
    if (!gl_FrontFacing) N = -N;

    float sunUp = clamp(uSunDir.y * 3.0 + 0.2, 0.0, 1.0);
    vec3 shallow = vec3(0.18, 0.80, 0.78);
    vec3 mid = vec3(0.02, 0.42, 0.56);
    vec3 deep = vec3(0.015, 0.13, 0.24);
    vec3 water = mix(shallow, mid, smoothstep(0.4, 5.0, vDepth));
    water = mix(water, deep, smoothstep(5.0, 28.0, vDepth));
    vec3 ambient = mix(uHorizon, uZenith, 0.5);
    water *= ambient * 0.9 + uSunColor * max(uSunDir.y, 0.0) * 0.6;

    vec3 R = reflect(-V, N);
    vec3 sky = mix(uHorizon, uZenith, clamp(R.y * 1.5, 0.0, 1.0));
    float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
    vec3 col = mix(water, sky, fres);
    float spec = pow(max(dot(R, uSunDir), 0.0), 220.0) * 3.0 + pow(max(dot(R, uSunDir), 0.0), 24.0) * 0.15;
    col += uSunColor * spec * sunUp;

    // shore foam and reef breakers
    float n = vnoise(vWorld.xz * 0.35 + uTime * 0.25) * 0.6 + vnoise(vWorld.xz * 1.3 - uTime * 0.4) * 0.4;
    float shore = smoothstep(0.9, 0.05, vDepth) * (0.55 + 0.45 * sin(uTime * 1.6 - vDepth * 9.0 + n * 3.0));
    // the swash line: bright foam at the very edge while the water runs up, thinning as it draws back
    float lap = smoothstep(0.35, 0.0, vDepth) * (0.25 + 0.95 * vWash) * smoothstep(0.25, 0.55, n + 0.15);
    shore = max(shore * (0.65 + 0.5 * vWash), lap);
    float reef = smoothstep(2.2, 1.2, vDepth) * smoothstep(0.8, 1.4, vDepth) * smoothstep(0.55, 0.8, n);
    float foam = clamp(max(shore * smoothstep(0.35, 0.6, n + 0.2), reef), 0.0, 1.0);
    col = mix(col, vec3(0.95) * (ambient + uSunColor * 0.5), foam * 0.85);

    float alpha = mix(0.45, 0.97, smoothstep(0.15, 3.5, vDepth));
    alpha = max(alpha, foam);
    if (!gl_FrontFacing) { col = mix(vec3(0.1, 0.45, 0.5), sky, 0.3) * (0.4 + sunUp * 0.6); alpha = 0.9; }

    float fog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    col = mix(col, uFogColor, clamp(fog, 0.0, 1.0));
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class Ocean {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  private snap = 12;

  private readonly depthData: Uint8Array;
  private readonly depthTex: THREE.DataTexture;
  private readonly tw: number;
  private readonly th: number;
  private readonly minX: number;
  private readonly minZ: number;
  private readonly texel: number;
  private filled = new Set<string>();

  constructor(private world: World, private queue: SliceQueue) {
    // One depth texture for every sector on the island (0..25 m mapped to 0..255, 4 m per texel, one byte each).
    // Sectors fill their part when they first load; until then it reads "deep", as the open sea did before.
    this.texel = SECTOR.gridStep * 2;
    this.minX = Math.min(...SECTORS.map((d) => d.ox)) - SECTOR.half;
    this.minZ = Math.min(...SECTORS.map((d) => d.oz)) - SECTOR.half;
    const spanX = Math.max(...SECTORS.map((d) => d.ox)) + SECTOR.half - this.minX;
    const spanZ = Math.max(...SECTORS.map((d) => d.oz)) + SECTOR.half - this.minZ;
    this.tw = Math.round(spanX / this.texel) + 1;
    this.th = Math.round(spanZ / this.texel) + 1;
    this.depthData = new Uint8Array(this.tw * this.th).fill(255);
    const tex = new THREE.DataTexture(this.depthData, this.tw, this.th, THREE.RedFormat);
    tex.unpackAlignment = 1;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    this.depthTex = tex;
    for (const id of world.loadedIds()) this.addSector(SECTORS.find((d) => d.id === id)!, true);

    this.material = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uDepthTex: { value: this.depthTex },
        uDepthOrigin: { value: new THREE.Vector2(this.minX, this.minZ) },
        uDepthSpan: { value: new THREE.Vector2((this.tw - 1) * this.texel, (this.th - 1) * this.texel) },
        uWaveScale: { value: 1 },
        uDetail: { value: 1 },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uSunColor: { value: new THREE.Color(1, 1, 1) },
        uZenith: { value: new THREE.Color(0.3, 0.5, 0.8) },
        uHorizon: { value: new THREE.Color(0.7, 0.8, 0.9) },
        uFogColor: { value: new THREE.Color(0.7, 0.8, 0.9) },
        uFogDensity: { value: 0.002 },
      },
    });
    const geo = oceanGeometry(3200, 112);
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.name = 'ocean';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  /** Write a sector's sea depth into the shared texture (once; the authored shape does not change). */
  addSector(def: SectorDef, now = false): void {
    if (this.filled.has(def.id)) return;
    this.filled.add(def.id);
    const job = this.fillDepth(def);
    if (now) { for (const _ of job) void _; this.depthTex.needsUpdate = true; } else this.queue.add(`ocean:${def.id}`, job, () => { this.depthTex.needsUpdate = true; });
  }

  private *fillDepth(def: SectorDef): Job {
    const n = Math.round(SECTOR.size / this.texel) + 1;
    const i0 = Math.round((def.ox - SECTOR.half - this.minX) / this.texel), j0 = Math.round((def.oz - SECTOR.half - this.minZ) / this.texel);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = def.ox - SECTOR.half + i * this.texel, z = def.oz - SECTOR.half + j * this.texel;
        const d = Math.min(25, Math.max(0, -this.world.height(x, z)));
        this.depthData[(j0 + j) * this.tw + i0 + i] = Math.round((d / 25) * 255);
      }
      if (j % 16 === 15) yield;
    }
  }

  /** Wave height: 1 = everyday sea, about 2 = storm. */
  setSwell(scale: number): void { this.material.uniforms.uWaveScale.value = scale; }

  setQuality(detail: number): void { this.material.uniforms.uDetail.value = detail; }

  update(time: number, camPos: THREE.Vector3, light: OceanLighting): void {
    const u = this.material.uniforms;
    u.uTime.value = time;
    creekUniforms.uTime.value = time;
    creekUniforms.uSky.value.copy(light.zenith).lerp(light.horizon, 0.55);
    u.uSunDir.value.copy(light.sunDir);
    u.uSunColor.value.copy(light.sunColor);
    u.uZenith.value.copy(light.zenith);
    u.uHorizon.value.copy(light.horizon);
    u.uFogColor.value.copy(light.fogColor);
    u.uFogDensity.value = light.fogDensity;
    this.mesh.position.set(Math.round(camPos.x / this.snap) * this.snap, 0, Math.round(camPos.z / this.snap) * this.snap);
  }
}

/**
 * Ocean grid that is fine near the camera and coarse far away (the mesh follows the camera).
 * Each axis maps u ∈ [-1, 1] to x = half · (0.3u + 0.7u³): about 9 m spacing at the centre (the old
 * uniform grid had 20 m) growing to about 75 m at the horizon, where fog hides it. 112² cells ≈ 25k
 * triangles instead of 51k.
 */
function oceanGeometry(size: number, segments: number): THREE.BufferGeometry {
  const half = size / 2;
  const warp = (u: number) => half * (0.3 * u + 0.7 * u * u * u);
  const pos: number[] = [], uv: number[] = [], nrm: number[] = [], idx: number[] = [];
  for (let j = 0; j <= segments; j++) {
    const z = warp((j / segments) * 2 - 1);
    for (let i = 0; i <= segments; i++) {
      const x = warp((i / segments) * 2 - 1);
      pos.push(x, 0, z); nrm.push(0, 1, 0); uv.push(i / segments, 1 - j / segments);
    }
  }
  const row = segments + 1;
  for (let j = 0; j < segments; j++) for (let i = 0; i < segments; i++) {
    const a = j * row + i, b = a + 1, c = a + row, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Kahu Creek water ribbon following the authored channel. */
export function buildCreekWater(world: World): THREE.Mesh {
  return creekRibbon(world, CREEK_PATH, { samples: 260, width0: 3.2, width1: 5.4, flowRepeat: 60 });
}

/** Kahu Creek's upper reach inside Elder Grove, built when that sector loads (null for sectors without a creek of their own). */
export function buildSectorCreek(world: World, def: SectorDef): THREE.Mesh | null {
  if (def.id !== 'elder-grove') return null;
  const path = smoothPath(ELDER_CREEK).map(([x, z]) => [x + def.ox, z + def.oz] as [number, number]);
  // it ends where Wreck Coast's ribbon begins (3.2 m half-width, flow pattern 60 repeats over 640 m)
  return creekRibbon(world, path, { samples: 200, width0: 2.4, width1: 3.2, flowRepeat: 50 });
}

function creekRibbon(world: World, path: ReadonlyArray<[number, number]>, o: { samples: number; width0: number; width1: number; flowRepeat: number }): THREE.Mesh {
  const pts = path.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const samples = o.samples;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);
    const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    const width = o.width0 + (o.width1 - o.width0) * t;
    const level = world.creekWaterLevel(p.x, p.z);
    for (const s of [-1, 1]) {
      pos.push(p.x + side.x * width * s, level, p.z + side.z * width * s);
      uv.push(s < 0 ? 0 : 1, t * o.flowRepeat);
    }
    if (i < samples) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0x24423a, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.62, side: THREE.DoubleSide });
  addCreekFlow(mat);
  const m = new THREE.Mesh(g, mat);
  m.name = 'creek-water';
  m.renderOrder = 1;
  return m;
}

/** Time for the creek's flow animation; Ocean.update advances it. */
export const creekUniforms = { uTime: { value: 0 }, uSky: { value: new THREE.Color(0.7, 0.8, 0.9) } };

/**
 * Moving water for Kahu Creek on top of the standard material: ripples and pale streaks travel downstream
 * (uv.y runs source → mouth), with broken foam along the banks.
 */
function addCreekFlow(mat: THREE.MeshStandardMaterial): void {
  mat.defines = { ...(mat.defines ?? {}), USE_UV: '' };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = creekUniforms.uTime;
    shader.uniforms.uSky = creekUniforms.uSky;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime;
        uniform vec3 uSky;
        float cHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float cNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(cHash(i), cHash(i + vec2(1, 0)), u.x), mix(cHash(i + vec2(0, 1)), cHash(i + vec2(1, 1)), u.x), u.y);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float across = abs(vUv.x - 0.5) * 2.0;                       // 0 mid-stream, 1 at the bank
        vec2 fp = vec2(vUv.x * 6.0, vUv.y * 1.6 - uTime * 0.45);      // long streaks drifting downstream
        float n1 = cNoise(fp);
        float n2 = cNoise(fp * 2.3 + vec2(5.2, -uTime * 0.7));
        float streak = smoothstep(0.62, 0.8, n1 * 0.65 + n2 * 0.35) * (1.0 - across);
        float bank = smoothstep(0.9, 1.0, across + (n2 - 0.5) * 0.12) * 0.55;
        float foam = clamp(max(bank, streak * 0.4), 0.0, 1.0);
        // clear and shallow at the banks, so the bed shows; deeper and greener mid-stream
        diffuseColor.a *= mix(1.15, 0.4, across * across);
        diffuseColor.rgb = mix(diffuseColor.rgb * mix(0.85, 1.12, n1), vec3(0.86, 0.92, 0.9), foam * 0.7);
        diffuseColor.a = mix(diffuseColor.a, 0.9, foam);`)
      .replace('#include <opaque_fragment>', `
        // the sky lies on the water at a glancing angle
        float graze = pow(1.0 - saturate(abs(dot(normalize(vViewPosition), normal))), 3.0) * (1.0 - foam);
        outgoingLight = mix(outgoingLight, uSky, graze * 0.55);
        diffuseColor.a = max(diffuseColor.a, graze * 0.85);
        #include <opaque_fragment>`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        {
          vec2 fq = vec2(vUv.x * 6.0, vUv.y * 8.0 - uTime * 1.6);
          float h0 = cNoise(fq);
          vec2 grad = vec2(cNoise(fq + vec2(0.05, 0.0)) - h0, cNoise(fq + vec2(0.0, 0.05)) - h0) / 0.05;
          normal = normalize(normal + vec3(grad, 0.0) * 0.09);
        }`);
  };
  mat.customProgramCacheKey = () => 'creek-flow-2';
}
