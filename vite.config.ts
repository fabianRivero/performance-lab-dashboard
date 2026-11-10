import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // El dashboard corre en otro puerto que la API: el proxy evita el
    // problema de CORS en desarrollo y hace que el frontend use rutas
    // relativas, que son las mismas que en produccion.
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      '/metrics': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  build: {
    // El dashboard se despliega como assets estaticos: no necesita Node en
    // produccion. Eso lo hace desplegable en cualquier CDN.
    outDir: 'dist',
    sourcemap: true,
  },
});
