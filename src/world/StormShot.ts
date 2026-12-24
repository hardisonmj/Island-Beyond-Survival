// The storm picture for the prologue (story scene 1.1, C1-12): the Meridian on the reef at night, seen from the shore side,
// in driving rain, with a lantern's glow and slow lightning. Built when the prologue starts; dispose() frees all of it.

import * as THREE from 'three';
import { LANDMARKS } from './WorldData';
import { mulberry32 } from '../util/noise';
import type { Environment } from './Environment';
import type { Ocean } from './Ocean';

const DROPS = 3000, BOX = 24; // rain fills a box round the camera

const RAIN_VERT = /* glsl */`
attribute float aEnd; attribute float aSpeed;
uniform float uTime; varying float vA;
void main() {
  vec3 p = position;
  float fall = uTime * aSpeed;
  p.y -= fall; p.x += fall * 0.28;                      // driven by the wind
  p = mod(p - cameraPosition, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
  p += vec3(-0.28, 1.0, 0.0) * aEnd * 0.62;              // the streak
  vA = (1.0 - aEnd) * smoothstep(${(BOX / 2).toFixed(1)}, 4.0, length(p));
  gl_Position = projectionMatrix * viewMatrix * vec4(p + cameraPosition, 1.0);
}`;
const RAIN_FRAG = /* glsl */`
uniform float uLight; varying float vA;
void main() { gl_FragColor = vec4(vec3(0.5, 0.57, 0.68) * (0.45 + uLight), vA * (0.6 + 0.4 * uLight)); }`;

export class StormShot {
  readonly group = new THREE.Group();
  private readonly u = { uTime: { value: 0 }, uLight: { value: 0 } };
  private readonly rain: THREE.LineSegments;
  private readonly glow: THREE.Sprite;
  private readonly ship: THREE.Object3D | undefined;
  private readonly shipZ: number;
  private readonly at = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private flashes: { t: number; peak: number }[] = [];
  private time = 0;

  constructor(private scene: THREE.Scene, private env: Environment, private ocean: Ocean) {
    const r = mulberry32(139);
    const pos: number[] = [], end: number[] = [], speed: number[] = [];
    for (let i = 0; i < DROPS; i++) {
      const p = [r() * BOX, r() * BOX, r() * BOX], s = 15 + r() * 7;
      for (const e of [0, 1]) { pos.push(p[0], p[1], p[2]); end.push(e); speed.push(s); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aEnd', new THREE.Float32BufferAttribute(end, 1));
    g.setAttribute('aSpeed', new THREE.Float32BufferAttribute(speed, 1));
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: RAIN_VERT, fragmentShader: RAIN_FRAG, transparent: true, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.rain.renderOrder = 5;

    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d')!, grd = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    // a small flame in a wide, faint halo; painted light, because a real lamp would make every material recompile
    grd.addColorStop(0, 'rgba(255,226,170,1)'); grd.addColorStop(0.07, 'rgba(255,176,84,0.95)'); grd.addColorStop(0.16, 'rgba(240,120,36,0.36)'); grd.addColorStop(1, 'rgba(200,80,20,0)');
    x.fillStyle = grd; x.fillRect(0, 0, 64, 64);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
    this.glow.scale.setScalar(7);

    const wreck = LANDMARKS.find((l) => l.id === 'wreck')!;
    this.at.set(wreck.x - 17, 2.6, wreck.z - 22);
    this.look.set(wreck.x - 3, 5.6, wreck.z + 2.4);
    this.glow.position.set(wreck.x - 3.6, 5.2, wreck.z - 3.2);
    this.group.add(this.rain, this.glow);
    this.group.name = 'storm-shot';
    scene.add(this.group);
    env.overcast = 1;
    env.moonFrom = new THREE.Vector3(-120, 110, -60); // lightning strikes on the side we see
    ocean.setSwell(2);
    this.ship = scene.getObjectByName('meridian');
    this.shipZ = this.ship?.rotation.z ?? 0;
  }

  /** Lightning that swells and dies over about a second (never a strobe). `peak` 0..1. */
  lightning(peak: number): void { this.flashes.push({ t: 0, peak }); }

  /** Where the camera stands, swaying as if you were in the water. `steady` for people who asked for less motion. */
  update(dt: number, camera: THREE.PerspectiveCamera, steady: boolean): void {
    this.time += dt;
    const t = this.time;
    let light = steady ? 0.22 : 0.03;
    for (const f of this.flashes) { f.t += dt; light += f.peak * Math.min(1, f.t / 0.12) * Math.exp(-Math.max(0, f.t - 0.12) * 2.6); }
    this.flashes = this.flashes.filter((f) => f.t < 3);
    this.env.flash = light;
    this.u.uLight.value = light;
    this.u.uTime.value = steady ? 0 : t;
    const m = steady ? 0 : 1;
    this.glow.material.opacity = 0.85 + 0.15 * Math.sin(t * 7) * Math.sin(t * 3.1) * m; // the flame gutters
    if (this.ship) this.ship.rotation.z = this.shipZ + m * 0.035 * Math.sin(t * 0.9);
    camera.position.copy(this.at);
    camera.position.y += m * 0.5 * Math.sin(t * 0.8);
    camera.position.x += m * 0.4 * Math.sin(t * 0.5);
    camera.lookAt(this.look);
    camera.rotateZ(m * 0.02 * Math.sin(t * 0.7));
  }

  dispose(): void {
    this.scene.remove(this.group);
    this.env.flash = this.env.overcast = 0;
    this.env.moonFrom = null;
    this.ocean.setSwell(1);
    if (this.ship) this.ship.rotation.z = this.shipZ;
    this.rain.geometry.dispose();
    (this.rain.material as THREE.Material).dispose();
    this.glow.material.map?.dispose();
    this.glow.material.dispose();
  }
}
