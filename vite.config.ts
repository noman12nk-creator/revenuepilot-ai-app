import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
  server: {
    hmr: process.env.DISABLE_HMR !== 'true',
    watch: process.env.DISABLE_HMR === 'true' ? null : {},
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /node_modules\/(?:react|react-dom|scheduler)\//,
            },
            {
              name: 'firebase-auth-vendor',
              test: /node_modules\/(?:firebase\/auth|@firebase\/auth)\//,
            },
            {
              name: 'firebase-firestore-vendor',
              test: /node_modules\/(?:firebase\/firestore|@firebase\/firestore)\//,
            },
            {
              name: 'firebase-app-vendor',
              test: /node_modules\/(?:firebase\/app|@firebase\/app)\//,
            },
            {
              name: 'firebase-shared-vendor',
              test: /node_modules\/@firebase\/(?:util|component|logger|installations|heartbeat|app-check-interop-types|auth-interop-types|webchannel-wrapper|proto3-json-serializer)\//,
            },
            {
              name: 'motion-vendor',
              test: /node_modules\/(?:motion|framer-motion)\//,
            },
            {
              name: 'icons-vendor',
              test: /node_modules\/lucide-react\//,
            },
          ],
        },
      },
    },
  },
});
