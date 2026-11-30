// PLACEHOLDER player character: a procedural low-poly castaway with code-driven animation
// (idle, walk, run, crouch, jump, swim). It exists so third-person play works today.
// Production replaces it with a rigged GLB character + animation clips (ASSET_INVENTORY.md: CHAR-001).

import * as THREE from 'three';

export interface AnimInput { speed: number; grounded: boolean; swimming: boolean; crouching: boolean; vy: number; dt: number }

function limb(len: number, r: number, mat: THREE.Material): { pivot: THREE.Group; mesh: THREE.Mesh } {
  const pivot = new THREE.Group();
  const geo = new THREE.CapsuleGeometry(r, Math.max(0.01, len - 2 * r), 4, 8);
  geo.translate(0, -len / 2, 0);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  pivot.add(mesh);
  return { pivot, mesh };
}

export class CharacterModel {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private hips = new THREE.Group();
  private torso!: THREE.Group;
  private head!: THREE.Group;
  private armL!: THREE.Group; private armR!: THREE.Group;
  private foreL!: THREE.Group; private foreR!: THREE.Group;
  private legL!: THREE.Group; private legR!: THREE.Group;
  private shinL!: THREE.Group; private shinR!: THREE.Group;
  private phase = 0;
  private blendRun = 0;
  private blendSwim = 0;
  private blendCrouch = 0;

  constructor() {
    const skin = new THREE.MeshStandardMaterial({ color: 0xc58c64, roughness: 0.7 });
    const shirt = new THREE.MeshStandardMaterial({ color: 0xc9d3d6, roughness: 0.9 });
    const shorts = new THREE.MeshStandardMaterial({ color: 0x7d6a4c, roughness: 0.95 });
    const hair = new THREE.MeshStandardMaterial({ color: 0x2b2018, roughness: 0.8 });

    this.root.name = 'player-character';
    this.root.add(this.body);
    this.body.add(this.hips);
    this.hips.position.y = 0.95;

    // torso
    this.torso = new THREE.Group();
    this.hips.add(this.torso);
    const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.38, 4, 10), shirt);
    chest.scale.set(1.15, 1, 0.75);
    chest.position.y = 0.32;
    chest.castShadow = true;
    this.torso.add(chest);
    const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.08, 4, 10), shorts);
    pelvis.scale.set(1.15, 1, 0.8);
    pelvis.position.y = 0.0;
    pelvis.castShadow = true;
    this.hips.add(pelvis);

    // head
    this.head = new THREE.Group();
    this.head.position.y = 0.72;
    this.torso.add(this.head);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.12, 8), skin);
    neck.position.y = -0.04;
    this.head.add(neck);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), skin);
    skull.scale.set(0.95, 1.12, 1.05);
    skull.position.y = 0.12;
    skull.castShadow = true;
    this.head.add(skull);
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.122, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hair);
    hairCap.scale.set(0.98, 1.1, 1.1);
    hairCap.position.set(0, 0.14, 0.01);
    this.head.add(hairCap);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.05, 6), skin);
    nose.rotation.x = -Math.PI / 2;
    nose.position.set(0, 0.11, -0.12);
    this.head.add(nose);

    // arms (shoulders at torso top)
    const mkArm = (side: number) => {
      const upper = limb(0.3, 0.05, shirt);
      upper.pivot.position.set(0.24 * side, 0.55, 0);
      this.torso.add(upper.pivot);
      const fore = limb(0.28, 0.042, skin);
      fore.pivot.position.y = -0.3;
      upper.pivot.add(fore.pivot);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), skin);
      hand.position.y = -0.3;
      fore.pivot.add(hand);
      return [upper.pivot, fore.pivot];
    };
    [this.armL, this.foreL] = mkArm(-1);
    [this.armR, this.foreR] = mkArm(1);

    const mkLeg = (side: number) => {
      const thigh = limb(0.44, 0.075, shorts);
      thigh.pivot.position.set(0.1 * side, 0, 0);
      this.hips.add(thigh.pivot);
      const shin = limb(0.44, 0.058, skin);
      shin.pivot.position.y = -0.44;
      thigh.pivot.add(shin.pivot);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.22), skin);
      foot.position.set(0, -0.45, -0.05);
      foot.castShadow = true;
      shin.pivot.add(foot);
      return [thigh.pivot, shin.pivot];
    };
    [this.legL, this.shinL] = mkLeg(-1);
    [this.legR, this.shinR] = mkLeg(1);
  }

  update(a: AnimInput): void {
    const k = 1 - Math.exp(-a.dt * 10);
    this.blendRun += ((a.speed > 4.5 ? 1 : 0) - this.blendRun) * k;
    this.blendSwim += ((a.swimming ? 1 : 0) - this.blendSwim) * k;
    this.blendCrouch += ((a.crouching && !a.swimming ? 1 : 0) - this.blendCrouch) * k;
    const moving = Math.min(1, a.speed / 2);
    this.phase += a.dt * (a.swimming ? 2.2 : 2.1 + a.speed * 1.35);
    const s = Math.sin(this.phase), c = Math.cos(this.phase);
    const stride = (0.55 + 0.35 * this.blendRun) * moving;
    const air = a.grounded || a.swimming ? 0 : 1;

    // legs
    let lL = s * stride, lR = -s * stride;
    let kL = Math.max(0, -c) * stride * 1.3 + 0.05, kR = Math.max(0, c) * stride * 1.3 + 0.05;
    if (air) { lL = -0.5; lR = 0.25; kL = 0.9; kR = 0.4; }
    lL -= this.blendCrouch * 0.9; lR -= this.blendCrouch * 0.9; kL += this.blendCrouch * 1.4; kR += this.blendCrouch * 1.4;
    // swimming: flutter kick, body horizontal
    const flutter = Math.sin(this.phase * 2.4) * 0.35;
    this.legL.rotation.x = THREE.MathUtils.lerp(lL, flutter, this.blendSwim);
    this.legR.rotation.x = THREE.MathUtils.lerp(lR, -flutter, this.blendSwim);
    this.shinL.rotation.x = THREE.MathUtils.lerp(kL, 0.25, this.blendSwim);
    this.shinR.rotation.x = THREE.MathUtils.lerp(kR, 0.25, this.blendSwim);

    // arms swing opposite legs; breaststroke when swimming
    const armSwing = s * stride * 0.9;
    const stroke = Math.sin(this.phase);
    this.armL.rotation.x = THREE.MathUtils.lerp(-armSwing + air * -1.2, -2.6 + stroke * 0.8, this.blendSwim);
    this.armR.rotation.x = THREE.MathUtils.lerp(armSwing + air * -1.2, -2.6 + stroke * 0.8, this.blendSwim);
    this.armL.rotation.z = THREE.MathUtils.lerp(-0.08, -0.5 - stroke * 0.4, this.blendSwim);
    this.armR.rotation.z = THREE.MathUtils.lerp(0.08, 0.5 + stroke * 0.4, this.blendSwim);
    this.foreL.rotation.x = -0.25 - this.blendRun * 0.9 * moving;
    this.foreR.rotation.x = -0.25 - this.blendRun * 0.9 * moving;

    // body: bob, lean into runs, lie flat to swim, drop to crouch
    const bob = Math.abs(c) * 0.05 * moving * (1 - this.blendSwim) + (1 - moving) * Math.sin(this.phase * 0.5) * 0.008;
    this.hips.position.y = 0.95 + bob - this.blendCrouch * 0.38 - this.blendSwim * 0.35;
    this.torso.rotation.x = -0.08 * moving - 0.15 * this.blendRun - 0.35 * this.blendCrouch;
    this.body.rotation.x = -this.blendSwim * 1.25;
    this.head.rotation.x = this.blendSwim * 1.0;
  }
}
