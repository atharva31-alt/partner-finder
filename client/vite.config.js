import { publicPages } from './seo/plugin.mjs';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { deployment } from './deployment.mjs';
import process from 'node:process';

export default defineConfig(({ command, mode }) => {
  const config = deployment({
    ...(process.env.PF_ISOLATED_BUILD === '1'
      ? {
          VITE_API_URL: process.env.VITE_API_URL,
          VITE_GOOGLE_CLIENT_ID: process.env.VITE_GOOGLE_CLIENT_ID,
        }
      : loadEnv(mode, process.cwd())),
    VERCEL_ENV: command === 'build' ? process.env.VERCEL_ENV : undefined,
  });
  return {
    define: {
      'import.meta.env.PF_BASE': JSON.stringify(config.baseURL),
      'import.meta.env.PF_UNCONFIGURED': JSON.stringify(config.missing),
    },
    plugins: [
      react(),
      publicPages(config, process.env.VERCEL_ENV),
      {
        name: 'api-content-policy',
        apply: 'build',
        transformIndexHtml() {
          return [
            {
              tag: 'meta',
              attrs: { 'http-equiv': 'Content-Security-Policy', content: config.policy },
              injectTo: 'head-prepend',
            },
          ];
        },
      },
    ],
    server: { port: 5173, proxy: { '/api': 'http://localhost:5000' } },
  };
});
