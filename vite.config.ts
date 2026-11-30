import { defineConfig, loadEnv } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const base = env.VITE_BASE_PATH || '/';

  return {
    base,
    plugins: [
      preact(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'icons/favicon.svg',
          'icons/apple-touch-icon-180.png',
          'icons/pwa-192.png',
          'icons/pwa-512.png',
          'icons/maskable-512.png',
          'art/*.webp',
          'art/*.png',
        ],
        manifest: {
          name: 'Eggsplosion — Galactic Poultry Defense',
          short_name: 'Eggsplosion',
          description:
            'Modern 60FPS cel-shaded cosmic arcade shooter inspired by Chicken Invaders for Mobile & PC.',
          theme_color: '#0B0D24',
          background_color: '#0B0D24',
          display: 'standalone',
          orientation: 'any',
          start_url: base,
          scope: base,
          icons: [
            {
              src: 'icons/pwa-192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: 'icons/pwa-512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: 'icons/maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,woff2,webp,png,svg}'],
          cleanupOutdatedCaches: true,
        },
      }),
    ],
    build: {
      target: 'es2022',
      sourcemap: false,
    },
  };
});
