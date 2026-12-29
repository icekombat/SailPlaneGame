import { defineConfig } from 'vitest/config';
import { lobbyServer, sharePreview, singleFile } from './scripts/vite-plugins.ts';

/** SITE_URL=https://… npm run build trägt die Adresse für die Link-Vorschau ein. */
export default defineConfig({ base: './', plugins: [sharePreview(process.env.SITE_URL), singleFile(), lobbyServer()], define: { __VERSION__: JSON.stringify(process.env.GITHUB_SHA ?? 'dev') }, test: { testTimeout: 30000 } });
