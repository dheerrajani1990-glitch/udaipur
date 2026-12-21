import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths: the build works from a domain root (Vercel/Netlify)
  // or from a sub-folder (e.g. GitHub Pages project sites).
  base: './',
  server: { host: true },
  preview: { host: true },
});
