import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons.svg'],
      manifest: {
        name: 'Stack Tracker',
        short_name: 'Stack Tracker',
        description: 'Peptide stack logger + peptide science weekly blog.',
        theme_color: '#0A0A0A',
        background_color: '#0A0A0A',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        icons: [
          {
            src: '/favicon.svg',
            sizes: '192x192',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
          {
            src: '/favicon.svg',
            sizes: '512x512',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        // Runtime caching so the blog is readable offline after first visit
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/lgjtjsdelqafseakofxo\.supabase\.co\/rest\/v1\/blog_posts/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'blog-posts-cache',
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
              },
            },
          },
          {
            urlPattern: /^https:\/\/lgjtjsdelqafseakofxo\.supabase\.co\/rest\/v1\/agent_runs/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'agent-runs-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 7,
              },
            },
          },
        ],
      },
      devOptions: {
        enabled: false, // don't register SW in `npm run dev` to avoid cache confusion
      },
    }),
  ],
})
