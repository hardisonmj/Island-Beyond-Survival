// Signs of someone else (docs/STORYBOARD.md, scene 1.6): bare footprints on the beach east of camp (C1-08)
// and a thin column of smoke beyond the headland (C1-09). Both places are authored in WorldData. Hidden until the story shows it (C1-10).

import * as THREE from 'three';
import { World } from './World';
import { smoothPath } from './Heightfield';
import { FOOTPRINTS, SMOKE } from './WorldData';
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

const SMOKE_VERT = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  // stands upright and turns to face the viewer
  vec4 base = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec2 away = cameraPosition.xz - base.xz;
  float dist = max(length(away), 0.01);
  // oversized so it can be seen from camp 830 m off; shrinks to a campfire's thread as you come close
  float k = clamp(dist / 700.0, 0.08, 1.0);
  base.xz += vec2(away.y, -away.x) / dist * position.x * k;
  base.y += position.y * k;
  gl_Position = projectionMatrix * viewMatrix * base;
}`;
const SMOKE_FRAG = /* glsl */`
uniform float uTime; uniform vec3 uColor; uniform float uStrength;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float h = vUv.y;
  // a thin thread that widens, wavers and leans away on the breeze as it climbs
  float mid = 0.3 + 0.34 * h * h + (noise(vec2(h * 5.0 - uTime * 0.10, 3.0)) - 0.5) * 0.16 * h;
  float width = 0.04 + 0.15 * h;
  float body = exp(-pow((vUv.x - mid) / width, 2.0));
  float puff = 0.7 + 0.9 * noise(vec2(vUv.x * 9.0, h * 14.0 - uTime * 0.35));
  float a = body * puff * smoothstep(0.0, 0.06, h) * pow(1.0 - h, 0.85) * uStrength;
  gl_FragColor = vec4(uColor, clamp(a, 0.0, 0.9));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** C1-09: a thin column of smoke beyond the headland. One card, so it is visible from camp although its sector is not loaded. */
export class DistantSmoke {
  readonly mesh: THREE.Mesh;
  private readonly u = { uTime: { value: 0 }, uColor: { value: new THREE.Color() }, uStrength: { value: 0 } };

  constructor(world: World) {
    const { x, z, height, width } = SMOKE;
    const g = new THREE.PlaneGeometry(width, height);
    g.translate(0, height / 2, 0);
    const m = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: SMOKE_VERT, fragmentShader: SMOKE_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.name = 'smoke';
    this.mesh.position.set(x, world.height(x, z), z);
    this.mesh.frustumCulled = false; // the shader turns the card, so its bounds are not the mesh's
    this.mesh.visible = false;
  }

  /** `daylight` 0..1: grey-white by day, a faint dark smudge at night. Takes a little of the haze's colour. */
  update(time: number, daylight: number, haze: THREE.Color): void {
    if (!this.mesh.visible) return;
    this.u.uTime.value = time;
    this.u.uColor.value.setRGB(0.2, 0.21, 0.235).multiplyScalar(0.12 + 0.88 * daylight).lerp(haze, 0.12);
    this.u.uStrength.value = 0.35 + 0.65 * daylight;
  }
}
