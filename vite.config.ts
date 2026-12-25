import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** Packt Skript und Stil in die index.html, damit das fertige Spiel auch per Doppelklick läuft. */
function singleFile(): Plugin {
  return {
    name: 'single-file',
    enforce: 'post',
    generateBundle(_, bundle) {
      const html = bundle['index.html'];
      if (html?.type !== 'asset') return;
      let page = String(html.source);
      for (const [name, item] of Object.entries(bundle)) {
        if (item.type === 'chunk') {
          const code = item.code.replace(/<\/script/g, '<\\/script');
          page = page.replace(new RegExp(`<script[^>]*src="[^"]*${item.fileName}"[^>]*></script>`), () => `<script type="module">${code}</script>`);
          delete bundle[name];
        } else if (name.endsWith('.css')) {
          page = page.replace(new RegExp(`<link[^>]*href="[^"]*${item.fileName}"[^>]*>`), () => `<style>${String(item.source)}</style>`);
          delete bundle[name];
        }
      }
      html.source = page;
    },
  };
}

export default defineConfig({ base: './', plugins: [singleFile()], test: { testTimeout: 30000 } });
