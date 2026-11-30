// Vite = the tool that builds the React app into plain files (client/dist).
// vite-plugin-pwa adds the "installable app" parts: manifest + service worker.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // Our own small service worker in src/sw.js (easier to read than a generated one,
      // and it builds fine even when the folder name contains an apostrophe).
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      registerType: 'autoUpdate', // new version → phones update automatically
      injectRegister: false, // we register it ourselves in src/main.jsx
      includeAssets: ['favicon.svg', 'apple-touch-icon-180x180.png', 'sample_birthdays.csv'],
      manifest: {
        name: 'Birthday Wishes — Dr. Amol Annadate',
        short_name: 'Birthdays',
        description: 'Automatic WhatsApp birthday wishes',
        lang: 'en-IN',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#C2410C',
        background_color: '#FFF8F1',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      injectManifest: {
        // Files the phone keeps for instant start. (/api data is never cached — see src/sw.js)
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      },
    }),
  ],
  server: {
    // During development, send /api calls to the Express server.
    proxy: { '/api': 'http://localhost:3000' },
  },
});
