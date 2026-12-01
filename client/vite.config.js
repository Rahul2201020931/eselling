import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the browser talks only to :5173; /api calls are forwarded to the Express server.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // ws: true lets the live chat socket through as well
    proxy: { '/api': { target: `http://localhost:${process.env.API_PORT || 5000}`, ws: true } },
  },
});
