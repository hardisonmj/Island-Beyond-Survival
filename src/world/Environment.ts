// Sky, sun, moon, stars, fog and the day/night cycle. Owns the scene lights.
// Weather (rain, storms, wind) plugs in here in Phase 7 by adjusting fog, light and sky.

import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { smoothstep, mulberry32 } from '../util/noise';
import type { OceanLighting } from './Ocean';

export const DAY_LENGTH_MINUTES = 24; // real minutes per in-game day

export class Environment {
  readonly sky = new Sky();
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly moon = new THREE.DirectionalLight(0x8fa8ff, 0);
  readonly hemi = new THREE.HemisphereLight(0xbfd8ff, 0x5a5034, 0.8);
  readonly fog = new THREE.FogExp2(0xbcd0dc, 0.0022);
  readonly lighting: OceanLighting;
  /** Hours, 0..24 */
  hour = 8.5;
  day = 1;
  /** Lightning, 0..1: lifts the sky, moon and fill light for a moment. Set by whatever makes the storm. */
  flash = 0;
  /** Storm cloud, 0..1: hides the stars. */
  overcast = 0;
  /** Where the moon and lightning shine from, relative to the focus; null = opposite the sun. */
  moonFrom: THREE.Vector3 | null = null;
  private stars: THREE.Points;
  private sunDir = new THREE.Vector3();
  private baseFog = 0.0022;
  /** How bright the sky is drawn, and the blue it keeps after dark. */
  private readonly skyGain = { value: 1 };
  private readonly skyNight = { value: new THREE.Color() };

  constructor(scene: THREE.Scene) {
    this.sky.scale.setScalar(9000);
    const u = this.sky.material.uniforms;
    u.turbidity.value = 2.6;
    u.rayleigh.value = 2.3;
    u.mieCoefficient.value = 0.0024;
    u.mieDirectionalG.value = 0.82;
    // The sky model is far brighter at noon than at dusk and would burn to white, and goes fully black at night.
    const sm = this.sky.material;
    sm.uniforms.uGain = this.skyGain;
    sm.uniforms.uNight = this.skyNight;
    sm.fragmentShader = 'uniform float uGain;\nuniform vec3 uNight;\n' + sm.fragmentShader.replace('gl_FragColor = vec4( texColor, 1.0 );', 'gl_FragColor = vec4( texColor * uGain + uNight * ( 1.6 - 0.9 * clamp( direction.y, 0.0, 1.0 ) ), 1.0 );');
    scene.add(this.sky);

    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.6;
    this.sun.shadow.intensity = 0.72; // tropical skylight fills shadows; keeps the jungle floor readable
    scene.add(this.sun, this.sun.target, this.moon, this.moon.target, this.hemi);
    scene.fog = this.fog;

    // stars
    const r = mulberry32(99);
    const pos: number[] = [];
    for (let i = 0; i < 1600; i++) {
      const th = r() * Math.PI * 2, ph = Math.acos(r() * 0.95);
      pos.push(Math.sin(ph) * Math.cos(th) * 4000, Math.cos(ph) * 4000, Math.sin(ph) * Math.sin(th) * 4000);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.stars.frustumCulled = false;
    scene.add(this.stars);

    this.lighting = {
      sunDir: new THREE.Vector3(0, 1, 0),
      sunColor: new THREE.Color(),
      zenith: new THREE.Color(),
      horizon: new THREE.Color(),
      fogColor: this.fog.color,
      fogDensity: this.fog.density,
    };
  }

  setShadows(enabled: boolean, mapSize: number, radius: number): void {
    this.sun.castShadow = enabled;
    this.sun.shadow.mapSize.set(mapSize, mapSize);
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -radius;
    cam.right = cam.top = radius;
    cam.near = 1; cam.far = 600;
    cam.updateProjectionMatrix();
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null as unknown as THREE.WebGLRenderTarget; }
  }

  setViewDistance(d: number): void {
    this.baseFog = 1.25 / d; // ~50% haze at view distance, near-opaque by 1.6×
  }

  get isNight(): boolean { return this.hour < 5.5 || this.hour > 19.5; }

  /** Advance time; returns true when a new day starts. */
  update(dt: number, focus: THREE.Vector3, timeScale = 1): void {
    const prev = this.hour;
    this.hour += (dt * timeScale * 24) / (DAY_LENGTH_MINUTES * 60);
    if (this.hour >= 24) { this.hour -= 24; this.day++; }
    void prev;
    this.apply(focus);
  }

  setHour(h: number, focus: THREE.Vector3): void {
    this.hour = ((h % 24) + 24) % 24;
    this.apply(focus);
  }

  private apply(focus: THREE.Vector3): void {
    // Sun rises in the east (+X) at 06:00, peaks at 12:00 (slightly north of overhead), sets west at 18:00.
    const a = ((this.hour - 6) / 12) * Math.PI;
    const elev = Math.sin(a);
    this.sunDir.set(Math.cos(a), elev, -0.35).normalize();
    const u = this.sky.material.uniforms;
    u.sunPosition.value.copy(this.sunDir);

    const day = smoothstep(-0.12, 0.25, elev);
    const golden = smoothstep(0.35, 0.0, Math.abs(elev)) * smoothstep(-0.15, 0.0, elev);
    const night = 1 - smoothstep(-0.2, 0.02, elev);
    // the half hour round sunrise and sunset, when the sun is at the horizon but the sky still lights the land
    const dusk = smoothstep(0.22, 0.02, elev) * smoothstep(-0.32, -0.06, elev);

    this.skyGain.value = 1 - 0.56 * smoothstep(0.05, 0.6, elev);
    this.skyNight.value.setRGB(0.012, 0.022, 0.055).multiplyScalar(night).addScalar(this.flash * 0.35);
    this.skyNight.value.r += 0.13 * dusk; this.skyNight.value.g += 0.12 * dusk; this.skyNight.value.b += 0.2 * dusk;

    const sunCol = new THREE.Color(1, 0.97, 0.9).lerp(new THREE.Color(1, 0.55, 0.28), golden);
    this.sun.color.copy(sunCol);
    this.sun.intensity = 3.2 * day;
    this.sun.position.copy(focus).addScaledVector(this.sunDir, 250);
    this.sun.target.position.copy(focus);
    this.sun.visible = day > 0.01;

    // moon opposite the sun
    this.moon.position.copy(focus).addScaledVector(this.sunDir, -250).setY(focus.y + 180);
    if (this.moonFrom) this.moon.position.copy(focus).add(this.moonFrom);
    this.moon.target.position.copy(focus);
    this.moon.intensity = 0.9 * night + 5 * this.flash; // bright tropical moonlight: night is dark but playable

    this.hemi.intensity = 0.3 + 1.0 * day + 0.32 * night + 0.6 * dusk + 1.6 * this.flash;
    this.hemi.color.setRGB(0.32, 0.4, 0.62).lerp(new THREE.Color(0.75, 0.85, 1.0), day);
    this.hemi.groundColor.setRGB(0.1, 0.11, 0.14).lerp(new THREE.Color(0.5, 0.45, 0.32), day);

    const fogDay = new THREE.Color(0.73, 0.82, 0.88);
    const fogSunset = new THREE.Color(0.93, 0.68, 0.5);
    const fogNight = new THREE.Color(0.05, 0.075, 0.12);
    this.fog.color.copy(fogNight).lerp(fogDay, day).lerp(fogSunset.multiplyScalar(0.3 + 0.7 * smoothstep(0, 0.6, day)), golden * 0.7);
    this.fog.density = this.baseFog * (1 + night * 0.3);

    (this.stars.material as THREE.PointsMaterial).opacity = night * 0.9 * (1 - this.overcast);
    this.stars.position.copy(focus);
    this.sky.position.copy(focus);

    const L = this.lighting;
    L.sunDir.copy(this.sunDir);
    L.sunColor.copy(sunCol).multiplyScalar(day + 0.15 * night);
    L.zenith.setRGB(0.02, 0.03, 0.07).lerp(new THREE.Color(0.18, 0.42, 0.78), day);
    L.horizon.copy(this.fog.color);
    L.fogDensity = this.fog.density;
  }

  /** 0 = midnight dark, 1 = full day. Used by audio, UI and gameplay. */
  get daylight(): number { return smoothstep(-0.12, 0.25, this.sunDir.y); }
}
