// MIC-133 (C1-01): one animated non-player figure, for the chapter 2 phone test (C1-02). Only `?qa&survivor` loads this
// file. It wears the player's rig, clips, geometry and textures; only the triangle list is thinned, in the browser.
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { loadCastaway } from '../player/CharacterModel';
import type { Game } from '../core/Game';

const TRIANGLES = 7600; // target, under the 8k limit
const CLIP = 'Idle_Loop';

const triangles = (g: THREE.BufferGeometry): number => (g.index?.count ?? g.attributes.position.count) / 3;

/** Same vertices (so the skinning still fits), fewer triangles. */
function thin(src: THREE.BufferGeometry, ratio: number): THREE.BufferGeometry {
  const p = src.attributes.position;
  const positions = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) positions.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3);
  const index = Uint32Array.from(src.index!.array);
  const [out] = MeshoptSimplifier.simplify(index, positions, 3, Math.floor((index.length * ratio) / 3) * 3, 1);
  const g = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(src.attributes)) g.setAttribute(name, a);
  g.setIndex(new THREE.BufferAttribute(out, 1));
  return g;
}

export interface TestSurvivor { debug(): { triangles: number; clip: string; time: number; x: number; z: number } }

/** Stands the figure 4 m ahead of where the player is now, a little to the right, facing back. */
export async function addTestSurvivor(game: Game): Promise<TestSurvivor> {
  const [{ clips, holder }] = await Promise.all([loadCastaway(), MeshoptSimplifier.ready]);
  const body = clone(holder);
  const meshes: THREE.SkinnedMesh[] = [];
  body.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh); });
  const ratio = TRIANGLES / meshes.reduce((n, m) => n + triangles(m.geometry), 0);
  for (const m of meshes) m.geometry = thin(m.geometry, ratio);

  const root = new THREE.Group();
  root.name = 'test-survivor';
  root.add(body);
  const { x: px, z: pz } = game.player.pos, yaw = game.player.yaw;
  const x = px - Math.sin(yaw) * 4 + Math.cos(yaw) * 1.2, z = pz - Math.cos(yaw) * 4 - Math.sin(yaw) * 1.2;
  root.position.set(x, game.world.height(x, z), z);
  root.rotation.y = yaw + Math.PI;
  game.scene.add(root);

  const mixer = new THREE.AnimationMixer(body);
  const action = mixer.clipAction(THREE.AnimationClip.findByName(clips, CLIP)!);
  action.play();
  let last = game.time;
  const tick = (): void => {
    requestAnimationFrame(tick);
    if (!game.paused) mixer.update(game.time - last);
    last = game.time;
    root.position.y = game.world.height(x, z); // its sector may stream in after it was placed
  };
  tick();

  const count = meshes.reduce((n, m) => n + triangles(m.geometry), 0);
  return { debug: () => ({ triangles: count, clip: action.getClip().name, time: mixer.time, x, z }) };
}
