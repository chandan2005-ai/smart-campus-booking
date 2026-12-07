import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Frontend runs on 5173; /api calls are forwarded to the Express backend on 5000
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
});
