// Hand-placed set dressing for the Wreck Coast: crash camp debris and the wreck on the reef.
// These are blockout-quality placeholders (tracked in ASSET_INVENTORY.md) awaiting authored models.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { World } from './World';
import { Colliders } from './Colliders';
import { LANDMARKS } from './WorldData';
import { woodTexture } from './Textures';

export function buildProps(world: World, colliders: Colliders): THREE.Group {
  const g = new THREE.Group();
  g.name = 'props';
  const wood = new THREE.MeshLambertMaterial({ map: woodTexture() });
  const darkWood = new THREE.MeshLambertMaterial({ map: woodTexture(), color: 0x6a5a48 });

  // Crash camp
  const camp = LANDMARKS.find((l) => l.id === 'crash-camp')!;
  const crates: [number, number, number, number][] = [[3.5, -2, 0.3, 0.9], [4.6, -1.1, 1.1, 0.7], [3.9, -3.2, 2.0, 0.8], [-4, 2.5, 0.5, 1.0]];
  for (const [dx, dz, rot, s] of crates) {
    const x = camp.x + dx, z = camp.z + dz;
    const m = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.8, s * 1.2), wood);
    m.position.set(x, world.height(x, z) + s * 0.35, z);
    m.rotation.set(0.05, rot, 0.08);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    colliders.add({ x, z, r: s * 0.6, y0: -5, y1: world.height(x, z) + s * 0.8, tag: 'props' });
  }
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.95, 12), darkWood);
  barrel.rotation.z = Math.PI / 2;
  barrel.position.set(camp.x - 3, world.height(camp.x - 3, camp.z - 2) + 0.33, camp.z - 2);
  barrel.castShadow = true;
  g.add(barrel);
  // torn sail rigged between two oars as a sunshade
  for (const dx of [-1.6, 1.6]) {
    const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.3, 6), wood);
    const x = camp.x + dx, z = camp.z + 4;
    oar.position.set(x, world.height(x, z) + 1.1, z);
    oar.castShadow = true;
    g.add(oar);
    colliders.add({ x, z, r: 0.12, y0: -5, y1: 50, tag: 'props' });
  }
  const sailGeo = new THREE.PlaneGeometry(3.6, 2.6, 8, 6);
  const sp = sailGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < sp.count; i++) sp.setZ(i, -0.35 * Math.cos((sp.getX(i) / 3.6) * Math.PI) + 0.08 * Math.sin(sp.getY(i) * 5));
  sailGeo.computeVertexNormals();
  const sail = new THREE.Mesh(sailGeo, new THREE.MeshLambertMaterial({ color: 0xd8cdb4, side: THREE.DoubleSide }));
  sail.rotation.x = -Math.PI / 2 + 0.35;
  sail.position.set(camp.x, world.height(camp.x, camp.z + 4) + 2.1, camp.z + 5.1);
  sail.castShadow = sail.receiveShadow = true;
  g.add(sail);

  // The Meridian, grounded on the reef
  const wreck = LANDMARKS.find((l) => l.id === 'wreck')!;
  const hull = new THREE.Shape();
  hull.moveTo(0, -14);
  hull.quadraticCurveTo(4.6, -8, 4.4, 4);
  hull.lineTo(3.8, 12);
  hull.lineTo(1.2, 13);
  hull.lineTo(-0.4, 9); // broken stern
  hull.lineTo(-3.8, 12);
  hull.lineTo(-4.4, 4);
  hull.quadraticCurveTo(-4.6, -8, 0, -14);
  const hullGeo = new THREE.ExtrudeGeometry(hull, { depth: 6, bevelEnabled: false, curveSegments: 10 });
  hullGeo.rotateX(-Math.PI / 2);
  const huv = hullGeo.getAttribute('uv') as THREE.BufferAttribute; // extrusion maps 1 repeat per metre: too busy to read as planks
  for (let i = 0; i < huv.count; i++) huv.setXY(i, huv.getX(i) * 0.12, huv.getY(i) * 0.4);
  const hullMesh = new THREE.Mesh(hullGeo, new THREE.MeshLambertMaterial({ map: woodTexture(), color: 0xa08a6c, side: THREE.DoubleSide }));
  hullMesh.castShadow = true;
  const ship = new THREE.Group();
  ship.name = 'meridian';
  ship.add(hullMesh);
  // Spars and rigging in one mesh: the leaning mainmast with its yard, a snapped foremast, bowsprit, rail and shrouds.
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const spar = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1 = r0, sides = 6): THREE.BufferGeometry => {
    const g2 = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), sides);
    g2.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()));
    return g2.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  };
  const top = V(-0.8, 15.5, -3), yardL = V(-4.2, 10.4, -3.2), yardR = V(4.4, 13.2, -3.2);
  const rig = [
    spar(V(0.8, 1.5, -3), top, 0.32, 0.2, 8), spar(yardL, yardR, 0.13),
    spar(V(0, 4, 5), V(0.4, 9.2, 5.5), 0.3, 0.22, 8), spar(V(0.4, 9, 5.5), V(4.6, 6.1, 7.4), 0.2, 0.12), // the snapped foremast hangs by its rigging
    spar(V(0, 6, -12), V(0, 9.4, -19), 0.2, 0.09), spar(V(0, 9.2, -18.6), top, 0.035, 0.035, 3),
  ];
  for (const s of [-1, 1]) {
    for (const z of [-5, -3.6, -2.2]) rig.push(spar(V(s * 4.2, 6, z + 1), V(-0.6, 13.6, -3), 0.035, 0.035, 3)); // shrouds
    rig.push(spar(V(s * 4.4, 7, -5), V(s * 4.3, 7, 5), 0.07, 0.07, 4));
    for (let z = -5; z <= 5; z += 2) rig.push(spar(V(s * 4.35, 5.9, z), V(s * 4.35, 7, z), 0.06, 0.06, 4));
  }
  const spars = new THREE.Mesh(mergeGeometries(rig), darkWood);
  spars.castShadow = true;
  ship.add(spars);
  // what is left of the mainsail, torn at the foot
  const cloth = new THREE.PlaneGeometry(1, 1, 10, 7), cp = cloth.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < cp.count; i++) {
    const u = cp.getX(i) + 0.5, v = 0.5 - cp.getY(i); // u along the yard, v down from it
    const drop = v * (5.2 - 2.6 * Math.abs(Math.sin(u * 9.4)) - 1.8 * u);
    cp.setXYZ(i, THREE.MathUtils.lerp(yardL.x, yardR.x, 0.06 + u * 0.8), THREE.MathUtils.lerp(yardL.y, yardR.y, 0.06 + u * 0.8) - drop, -3.3 - Math.sin(v * 2.6) * (0.5 + 0.4 * Math.sin(u * 7)));
  }
  cloth.computeVertexNormals();
  ship.add(new THREE.Mesh(cloth, sail.material));
  ship.position.set(wreck.x, -2.6, wreck.z);
  ship.rotation.set(0.05, 0.9, 0.22);
  g.add(ship);
  for (let k = -10; k <= 10; k += 5) {
    const v = new THREE.Vector3(0, 0, -k).applyAxisAngle(new THREE.Vector3(0, 1, 0), ship.rotation.y);
    colliders.add({ x: wreck.x + v.x, z: wreck.z + v.z, r: 3.8, y0: -10, y1: 4, tag: 'props' });
  }
  return g;
}
