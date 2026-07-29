import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, proxy /api to the local FastAPI backend (uvicorn on :8000) so the
// frontend can just call fetch('/api/...') without worrying about CORS.
// In production, set VITE_API_URL to your deployed backend URL instead
// (see frontend/.env.example) and the proxy is not used.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
});
