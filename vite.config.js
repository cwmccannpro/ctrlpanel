import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// CTRLpanel frontend dev server. Proxies /api → Express backend on :3001
export default defineConfig({
  plugins: [react()],
  // Fixture servers can re-optimize their own dependencies while this app is open.
  // Sharing Vite's default cache leaves lazy routes requesting obsolete files.
  cacheDir: 'node_modules/.vite-ctrlpanel',
  optimizeDeps: { entries: ['index.html', 'tablet.html'], include: ['pmtiles', 'pbf', '@mapbox/vector-tile'] },
  build: {
    // Glass artwork stays in its own files: inlined, every visitor would download all of it.
    assetsInlineLimit: (file) => (/src[\\/]assets[\\/][\w-]+\.svg$/.test(file) ? false : undefined),
    rollupOptions: {
      output: {
        // Libraries that rarely change get their own files, so shipping new app code
        // doesn't make returning visitors re-download React or the Supabase client.
        // (Pages, charts, markdown, Excalidraw… are already split by lazy routes.)
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|@remix-run)\//.test(id)) return 'react-vendor';
          if (/node_modules\/@supabase\//.test(id)) return 'supabase';
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    // Local test browsers keep locked cache files under this directory on Windows.
    watch: { ignored: ['**/.android-tools/**'] },
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});
