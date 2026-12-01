// Hand-placed set dressing for the Wreck Coast: crash camp debris and the wreck on the reef.
// These are blockout-quality placeholders (tracked in ASSET_INVENTORY.md) awaiting authored models.

import * as THREE from 'three';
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
  const hullMesh = new THREE.Mesh(hullGeo, new THREE.MeshLambertMaterial({ map: woodTexture(), color: 0x4a3a2c, side: THREE.DoubleSide }));
  hullMesh.castShadow = true;
  const ship = new THREE.Group();
  ship.add(hullMesh);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.32, 13, 8), darkWood);
  mast.position.set(0, 8, -3);
  mast.rotation.z = 0.12;
  mast.castShadow = true;
  ship.add(mast);
  const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 8, 6), darkWood);
  yard.position.set(0.8, 12, -3);
  yard.rotation.z = Math.PI / 2 - 0.5;
  ship.add(yard);
  ship.position.set(wreck.x, -2.6, wreck.z);
  ship.rotation.set(0.05, 0.9, 0.22);
  g.add(ship);
  for (let k = -10; k <= 10; k += 5) {
    const v = new THREE.Vector3(0, 0, -k).applyAxisAngle(new THREE.Vector3(0, 1, 0), ship.rotation.y);
    colliders.add({ x: wreck.x + v.x, z: wreck.z + v.z, r: 3.8, y0: -10, y1: 4, tag: 'props' });
  }
  return g;
}
