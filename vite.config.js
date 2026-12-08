import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
var host = process.env.TAURI_DEV_HOST;
export default defineConfig({
    plugins: [react()],
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src'),
        },
    },
    clearScreen: false,
    envPrefix: ['VITE_', 'TAURI_'],
    server: {
        port: 1420,
        strictPort: true,
        host: host || false,
        hmr: host
            ? {
                protocol: 'ws',
                host: host,
                port: 1421,
            }
            : undefined,
        watch: {
            ignored: ['**/src-tauri/**'],
        },
        proxy: {
            '/api/v1': {
                target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:3001',
                changeOrigin: true,
            },
        },
    },
});
