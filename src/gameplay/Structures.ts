// Player-built structures: placement preview, validity rules, building, and their behaviour.
// Phase 1: lean-to shelter and campfire. Phase 4 replaces placement with modular snapping
// pieces (floors, walls, platforms, treehouses) on top of the same save format.

import * as THREE from 'three';
import { Heightfield } from '../world/Heightfield';
import { Colliders } from '../world/Colliders';
import { thatchTexture, woodTexture, palmFrondTexture } from '../world/Textures';
import { rockGeometry } from '../world/VegetationGeometry';
import { SECTOR } from '../world/WorldData';

export type StructureType = 'leanto' | 'campfire';
export interface StructureSave { id: number; type: StructureType; x: number; z: number; rot: number }
interface Built extends StructureSave { obj: THREE.Object3D; light?: THREE.PointLight; flame?: THREE.Mesh }

const stickMat = () => new THREE.MeshLambertMaterial({ map: woodTexture() });

function pole(len: number, r = 0.06): THREE.Mesh {
  const g = new THREE.CylinderGeometry(r * 0.8, r, len, 6);
  g.translate(0, len / 2, 0);
  const m = new THREE.Mesh(g, stickMat());
  m.castShadow = true;
  return m;
}

export function buildLeanTo(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'leanto';
  for (const x of [-1.45, 1.45]) { const p = pole(2.0, 0.07); p.position.set(x, 0, 1.0); g.add(p); }
  const ridge = pole(3.3, 0.06); ridge.rotation.z = Math.PI / 2; ridge.position.set(1.65, 1.95, 1.0); g.add(ridge);
  // rafters from ridge to the back on the ground
  const slopeLen = Math.hypot(2.45, 1.95);
  const slopeAng = Math.atan2(2.45, 1.95);
  for (const x of [-1.4, 0, 1.4]) {
    const r = pole(slopeLen + 0.2, 0.05);
    r.position.set(x, 1.95, 1.0);
    r.rotation.x = -(Math.PI - slopeAng);
    g.add(r);
  }
  // roof: plane's +Y runs from the back edge on the ground up to the ridge
  const ridgeP = new THREE.Vector3(0, 2.0, 1.05), backP = new THREE.Vector3(0, 0.05, -1.45);
  const run = new THREE.Vector3().subVectors(ridgeP, backP);
  const roofGeo = new THREE.PlaneGeometry(3.4, run.length() + 0.3, 6, 4);
  const pa = roofGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pa.count; i++) pa.setZ(i, 0.05 * Math.sin(pa.getX(i) * 3) + 0.04 * Math.cos(pa.getY(i) * 4));
  roofGeo.computeVertexNormals();
  const roof = new THREE.Mesh(roofGeo, new THREE.MeshLambertMaterial({ map: thatchTexture(), side: THREE.DoubleSide }));
  roof.castShadow = true; roof.receiveShadow = true;
  roof.position.copy(ridgeP).add(backP).multiplyScalar(0.5);
  roof.rotation.x = Math.atan2(run.z, run.y);
  g.add(roof);
  // bedding
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.9), new THREE.MeshLambertMaterial({ map: palmFrondTexture(), alphaTest: 0.4, side: THREE.DoubleSide, color: 0xb0a060 }));
  bed.rotation.x = -Math.PI / 2;
  bed.rotation.z = Math.PI / 2;
  bed.position.set(0, 0.06, -0.1);
  bed.receiveShadow = true;
  g.add(bed);
  return g;
}

export function buildCampfire(): { group: THREE.Group; flame: THREE.Mesh } {
  const g = new THREE.Group();
  g.name = 'campfire';
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6d675f, roughness: 0.95, flatShading: true });
  const sg = rockGeometry(21);
  sg.scale(0.22, 0.2, 0.22);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const s = new THREE.Mesh(sg, stoneMat);
    s.position.set(Math.cos(a) * 0.6, 0.05, Math.sin(a) * 0.6);
    s.rotation.y = a * 3;
    s.castShadow = true;
    g.add(s);
  }
  for (let i = 0; i < 4; i++) {
    const log = pole(0.9, 0.05);
    log.rotation.z = Math.PI / 2 - 0.5;
    log.rotation.y = (i / 4) * Math.PI * 2;
    log.position.set(Math.cos((i / 4) * Math.PI * 2) * 0.25, 0.02, Math.sin((i / 4) * Math.PI * 2) * 0.25);
    g.add(log);
  }
  const flameMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uLit: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uTime; uniform float uLit; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        vec2 uv = vUv; float y = uv.y;
        float flick = n(vec2(uv.x*4.0, y*3.0 - uTime*3.5)) * 0.6 + n(vec2(uv.x*9.0, y*6.0 - uTime*6.0)) * 0.4;
        float shape = smoothstep(0.5, 0.0, abs(uv.x-0.5) * (1.4 + y*1.8)) * smoothstep(1.0, 0.1, y + flick*0.35);
        vec3 col = mix(vec3(1.0,0.35,0.05), vec3(1.0,0.85,0.4), smoothstep(0.6,0.0,y));
        gl_FragColor = vec4(col * shape * 1.6 * uLit, shape * uLit);
      }`,
  });
  const flame = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.3), flameMat);
  flame.position.y = 0.6;
  const flame2 = flame.clone(); flame2.rotation.y = Math.PI / 2;
  g.add(flame, flame2);
  return { group: g, flame };
}

const tmpV = new THREE.Vector3();

export class Structures {
  readonly group = new THREE.Group();
  private built: Built[] = [];
  private nextId = 1;
  private ghost: THREE.Object3D | null = null;
  private ghostType: StructureType | null = null;
  private ghostMat = new THREE.MeshBasicMaterial({ color: 0x55ff88, transparent: true, opacity: 0.45, depthWrite: false });
  ghostRot = 0;
  ghostValid = false;
  ghostReason = '';
  private ghostPos = new THREE.Vector3();

  constructor(private hf: Heightfield, private colliders: Colliders, private scene: THREE.Scene) {
    this.group.name = 'structures';
  }

  get placing(): StructureType | null { return this.ghostType; }

  startPlacement(type: StructureType): void {
    this.cancelPlacement();
    const obj = type === 'leanto' ? buildLeanTo() : buildCampfire().group;
    obj.traverse((o) => { if ((o as THREE.Mesh).isMesh) { (o as THREE.Mesh).material = this.ghostMat; (o as THREE.Mesh).castShadow = false; } });
    this.ghost = obj;
    this.ghostType = type;
    this.ghostRot = 0;
    this.scene.add(obj);
  }

  cancelPlacement(): void {
    if (this.ghost) this.scene.remove(this.ghost);
    this.ghost = null;
    this.ghostType = null;
  }

  /** Move the preview in front of the player and check the spot. */
  updatePlacement(px: number, pz: number, yaw: number): void {
    if (!this.ghost || !this.ghostType) return;
    const dist = this.ghostType === 'leanto' ? 3.6 : 2.4;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const x = px + fx * dist, z = pz + fz * dist;
    const y = this.hf.height(x, z);
    this.ghostPos.set(x, y, z);
    this.ghost.position.set(x, y, z);
    this.ghost.rotation.y = yaw + Math.PI + this.ghostRot; // opening faces the player
    const r = this.ghostType === 'leanto' ? 1.9 : 0.9;
    let valid = true, reason = '';
    if (y < 0.35 || this.hf.creekDist(x, z) < 4) { valid = false; reason = 'Too wet here'; }
    else {
      // flat enough: sample corners
      const hs = [-1, 1].flatMap((a) => [-1, 1].map((b) => this.hf.height(x + a * r * 0.7, z + b * r * 0.7)));
      if (Math.max(...hs) - Math.min(...hs) > (this.ghostType === 'leanto' ? 0.9 : 0.6)) { valid = false; reason = 'Ground too steep'; }
    }
    if (valid) {
      for (const c of this.colliders.query(x, z, r + 1)) {
        if (Math.hypot(c.x - x, c.z - z) < r + c.r - 0.2) { valid = false; reason = c.tag === 'vegetation' ? 'Blocked by a tree or rock' : 'Something is in the way'; break; }
      }
    }
    if (valid && (Math.abs(x) > SECTOR.playBounds.maxX - 5 || z < SECTOR.playBounds.minZ + 5)) { valid = false; reason = 'Too far out'; }
    this.ghostValid = valid;
    this.ghostReason = reason;
    this.ghostMat.color.set(valid ? 0x55ff88 : 0xff5544);
  }

  /** Finalise the preview into a real structure. Returns the saved record, or null if invalid. */
  confirmPlacement(): StructureSave | null {
    if (!this.ghost || !this.ghostType || !this.ghostValid) return null;
    const rec: StructureSave = { id: this.nextId++, type: this.ghostType, x: this.ghostPos.x, z: this.ghostPos.z, rot: this.ghost.rotation.y };
    this.cancelPlacement();
    this.spawn(rec);
    return rec;
  }

  private spawn(rec: StructureSave): void {
    const y = this.hf.height(rec.x, rec.z);
    let obj: THREE.Object3D;
    const b: Built = { ...rec, obj: null as unknown as THREE.Object3D };
    if (rec.type === 'leanto') {
      obj = buildLeanTo();
      // posts + low back edge are solid; you walk in from the open front
      const local: [number, number, number, number][] = [[-1.45, 1.0, 0.12, 2], [1.45, 1.0, 0.12, 2], [-1.2, -1.25, 0.4, 0.7], [0, -1.3, 0.4, 0.7], [1.2, -1.25, 0.4, 0.7]];
      for (const [lx, lz, r, h] of local) {
        tmpV.set(lx, 0, lz).applyAxisAngle(new THREE.Vector3(0, 1, 0), rec.rot);
        this.colliders.add({ x: rec.x + tmpV.x, z: rec.z + tmpV.z, r, y0: y - 1, y1: y + h, tag: `structure-${rec.id}` });
      }
    } else {
      const cf = buildCampfire();
      obj = cf.group;
      b.flame = cf.flame;
      const light = new THREE.PointLight(0xff8a3a, 0, 16, 1.6);
      light.position.set(0, 0.9, 0);
      obj.add(light);
      b.light = light;
      this.colliders.add({ x: rec.x, z: rec.z, r: 0.75, y0: y - 1, y1: y + 0.6, tag: `structure-${rec.id}` });
    }
    obj.position.set(rec.x, y, rec.z);
    obj.rotation.y = rec.rot;
    obj.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).receiveShadow = true; });
    b.obj = obj;
    this.built.push(b);
    this.group.add(obj);
  }

  /** The structure the player could use from here. */
  nearestUsable(x: number, z: number): StructureSave | null {
    let best: Built | null = null, bd = Infinity;
    for (const b of this.built) {
      const d = Math.hypot(b.x - x, b.z - z);
      const reach = b.type === 'leanto' ? 2.6 : 2.4;
      if (d < reach && d < bd) { bd = d; best = b; }
    }
    return best;
  }

  nearCampfire(x: number, z: number, radius: number): boolean {
    return this.built.some((b) => b.type === 'campfire' && Math.hypot(b.x - x, b.z - z) < radius);
  }

  /** Shelter near a point (for respawn). */
  shelterNear(): StructureSave | null { return this.built.find((b) => b.type === 'leanto') || null; }

  update(time: number, daylight: number): void {
    for (const b of this.built) {
      if (b.light && b.flame) {
        const flick = 0.85 + 0.15 * Math.sin(time * 13 + b.id) * Math.sin(time * 7.3);
        b.light.intensity = (6 + 12 * (1 - daylight)) * flick;
        (b.flame.material as THREE.ShaderMaterial).uniforms.uTime.value = time;
      }
    }
  }

  count(type?: StructureType): number { return type ? this.built.filter((b) => b.type === type).length : this.built.length; }

  toJSON(): StructureSave[] { return this.built.map(({ id, type, x, z, rot }) => ({ id, type, x, z, rot })); }

  load(list: StructureSave[] | undefined): void {
    for (const b of this.built) { this.group.remove(b.obj); this.colliders.removeTag(`structure-${b.id}`); }
    this.built = [];
    this.nextId = 1;
    for (const s of list || []) {
      if (s.type !== 'leanto' && s.type !== 'campfire') continue;
      this.spawn(s);
      this.nextId = Math.max(this.nextId, s.id + 1);
    }
  }
}
