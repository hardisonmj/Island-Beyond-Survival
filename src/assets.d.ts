// Vite turns `import url from './file.glb?url'` into a hashed asset URL (cached for a year by Netlify).
declare module '*?url' {
  const url: string;
  export default url;
}
