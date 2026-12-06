import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    const isProd = mode === 'production';

    return {
      server: {
        port: 3000,
        host: '127.0.0.1',
      },
      plugins: [react()],
      // The worker imports this only after photos are selected. Pre-bundle it
      // before interaction so first-time discovery cannot reload the editor.
      optimizeDeps: { include: ['@mediapipe/tasks-vision'] },
      // In production (Vercel), do NOT bundle the API key into client JavaScript.
      // Requests route cleanly through /api/rate serverless proxy.
      define: isProd ? {} : {
        'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY || env.API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY || env.API_KEY)
      },
      resolve: {
        alias: {
          '@': fileURLToPath(new URL('.', import.meta.url)),
        }
      }
    };
});
