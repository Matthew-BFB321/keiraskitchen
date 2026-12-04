import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: "Keira's Kitchen",
        short_name: "Keira's Kitchen",
        description: 'Personal recipe library and cook mode.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        // Keep in sync with --color-bg in src/theme.css
        background_color: '#F7EFE4',
        theme_color: '#F7EFE4',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        // Fonts, wordmark and hero are self-hosted: precache them so the app looks right offline
        // (favicon.svg is already precached through includeAssets)
        globPatterns: ['**/*.{js,css,html,woff2}', 'assets/*.svg'],
      },
    }),
  ],
})
