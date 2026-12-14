// Vite turns `import url from './file.glb?url'` into a hashed asset URL (cached for a year by Netlify).
declare module '*?url' {
  const url: string;
  export default url;
}

// ships with three (no types); only the ?qa test survivor (MIC-133) uses it
declare module 'three/examples/jsm/libs/meshopt_simplifier.module.js' {
  export const MeshoptSimplifier: {
    ready: Promise<void>;
    simplify(indices: Uint32Array, positions: Float32Array, stride: number, targetIndexCount: number, targetError: number): [Uint32Array, number];
  };
}
