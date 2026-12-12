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
    // PWA section: owned by wave 3 (package 9). Wave 0 only makes the build emit
    // a manifest and a service worker.
    VitePWA({
      registerType: 'prompt',
      injectRegister: 'auto',
      includeAssets: ['fonts/*.woff2', 'icons/*.png'],
      manifest: {
        id: '/',
        name: 'Brewday',
        short_name: 'Brewday',
        description: 'Brewday picks which coffee to brew each day from the bags you have.',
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
      },
    }),
  ],
  preview: { port: 4173, strictPort: true },
});
