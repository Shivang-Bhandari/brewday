import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Design system v0.3, green bean light: --bg #F4F1E8, --text #1F3D2B.
const PAPER = '#f4f1e8';

export default defineConfig({
  resolve: {
    alias: { '@': new URL('./src', import.meta.url).pathname },
  },
  plugins: [
    react(),
    tailwindcss(),
    // PWA section: owned by wave 3 (package 9). Precache the built app shell and its
    // assets; the MVP makes no network calls, so there are no runtime caching rules.
    // Prompt-style updates: src/app/pwa registers dist/sw.js itself (registerSW.ts)
    // and shows "A new version is ready" with a Reload button; nothing reloads on its own.
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['fonts/*.woff2', 'icons/*.png'],
      manifest: {
        id: '/',
        name: 'Brewday',
        short_name: 'Brewday',
        description: 'Brewday picks which coffee to brew each day from the bags you have.',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: PAPER,
        background_color: PAPER,
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,woff2,svg,webmanifest}'],
        // Deep links (say /plan) open the precached index.html while offline.
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  preview: { port: 4173, strictPort: true },
});
