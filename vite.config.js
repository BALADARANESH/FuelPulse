import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(
      (process.env.VERCEL_GIT_COMMIT_SHA && process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7)) ||
        `v${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}`
    ),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'favicon.png', 'icons/*.png'],
      manifest: {
        name: 'FuelPulse – Smart Fuel Tracker',
        short_name: 'FuelPulse',
        description: 'Smart Fuel. Smarter Journeys. Track fuel, mileage, trips and vehicle maintenance.',
        theme_color: '#619DC6',
        background_color: '#F4F0E2',
        display: 'standalone',
        orientation: 'portrait-primary',
        start_url: '/',
        scope: '/',
        lang: 'en-IN',
        categories: ['utilities', 'lifestyle'],
        icons: [
          {
            src: '/icons/icon-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/icons/icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: '/icons/icon-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
        navigateFallback: '/index.html',
        // Precache only the core shell + essential icons so mobile PWA install & OTA updates finish in ~1-2s
        globPatterns: ['**/*.{html,css,ico,svg}', 'icons/icon-192x192.png', 'icons/icon-512x512.png', 'icons/icon-maskable-512x512.png', 'assets/index-*.js', 'assets/vendor-react-*.js'],
        globIgnores: ['**/vendor-pdf*', '**/vendor-recharts*', '**/vendor-xlsx*', '**/html2canvas*', '**/icon-72*', '**/icon-96*', '**/icon-128*', '**/icon-144*', '**/icon-152*', '**/icon-384*', '**/screenshot-*'],
        runtimeCaching: [
          {
            urlPattern: /\/assets\/.*\.(?:js|css)$/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'fuelpulse-assets-cache',
              expiration: { maxEntries: 60, maxAgeSeconds: 2592000 },
            },
          },
          {
            urlPattern: /^https:\/\/storage\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'firebase-storage-cache',
              expiration: { maxEntries: 50, maxAgeSeconds: 604800 },
            },
          },
        ],
      },
      devOptions: { enabled: true },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-recharts': ['recharts'],
          'vendor-pdf': ['jspdf', 'jspdf-autotable'],
          'vendor-xlsx': ['xlsx'],
          'vendor-firebase': ['firebase/app', 'firebase/auth', 'firebase/firestore', 'firebase/storage'],
        },
      },
    },
    chunkSizeWarningLimit: 800,
  },
  resolve: {
    alias: { '@': '/src' },
  },
})
