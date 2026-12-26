import { defineConfig } from 'vitest/config';
import { sharePreview, singleFile } from './scripts/vite-plugins.ts';

/** SITE_URL=https://… npm run build trägt die Adresse für die Link-Vorschau ein. */
export default defineConfig({ base: './', plugins: [sharePreview(process.env.SITE_URL), singleFile()], test: { testTimeout: 30000 } });
