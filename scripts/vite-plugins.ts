import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { runnerImport, type HtmlTagDescriptor, type Plugin } from 'vite';

/** Packt Skript und Stil in die index.html, damit das fertige Spiel auch per Doppelklick läuft. */
export function singleFile(): Plugin {
  return {
    name: 'single-file',
    enforce: 'post',
    generateBundle(_, bundle) {
      const html = bundle['index.html'];
      if (html?.type !== 'asset') return;
      let page = String(html.source);
      const pack = (name: string, tag: RegExp, content: string) => {
        if (!tag.test(page)) throw new Error(`${name} ließ sich nicht in die index.html packen`);
        page = page.replace(tag, () => content);
        delete bundle[name];
      };
      for (const [name, item] of Object.entries(bundle)) {
        if (item.type === 'chunk') {
          const code = item.code.replace(/<\/script/g, '<\\/script');
          pack(name, new RegExp(`<script[^>]*src="[^"]*${item.fileName}"[^>]*></script>`), `<script type="module">${code}</script>`);
        } else if (name.endsWith('.css')) {
          pack(name, new RegExp(`<link[^>]*href="[^"]*${item.fileName}"[^>]*>`), `<style>${String(item.source)}</style>`);
        }
      }
      html.source = page;
    },
  };
}

/**
 * Vorschaubild und Adresse müssen beim Teilen eines Links vollständig sein.
 * Ohne SITE_URL bleiben sie weg, Titel und Beschreibung stehen immer in der index.html.
 */
export function shareTags(site: string | undefined): HtmlTagDescriptor[] {
  if (!site) return [];
  if (!/^https?:\/\//.test(site)) throw new Error(`SITE_URL muss mit https:// beginnen, nicht „${site}“`);
  const base = site.endsWith('/') ? site : `${site}/`;
  const meta = (attrs: Record<string, string>): HtmlTagDescriptor => ({ tag: 'meta', attrs, injectTo: 'head' });
  return [
    { tag: 'link', attrs: { rel: 'canonical', href: base }, injectTo: 'head' },
    meta({ property: 'og:url', content: base }),
    meta({ property: 'og:image', content: new URL('vorschau.jpg', base).href }),
    meta({ property: 'og:image:width', content: '1200' }),
    meta({ property: 'og:image:height', content: '630' }),
    meta({ property: 'og:image:alt', content: 'Ein Segelflugzeug vor den Alpen, unten Schloss Neuschwanstein' }),
    meta({ name: 'twitter:card', content: 'summary_large_image' }),
  ];
}

export const sharePreview = (site: string | undefined): Plugin => ({ name: 'share-preview', apply: 'build', transformIndexHtml: () => shareTags(site) });

type Upgrade = (request: IncomingMessage, socket: Duplex) => void;

/** Lässt den Lobbyserver für „Mit Freunden“ beim Entwickeln und in der Vorschau mitlaufen. */
export function lobbyServer(): Plugin {
  let ready: Promise<Upgrade> | null = null;
  const attach = (http: { on(type: 'upgrade', handler: Upgrade): unknown } | null) =>
    void http?.on('upgrade', (request, socket) => {
      if (!request.url?.startsWith('/lobby/')) return;
      ready ??= runnerImport<{ upgrade: Upgrade }>('./server/local.ts').then(({ module }) => module.upgrade);
      ready.then((upgrade) => upgrade(request, socket), () => socket.destroy());
    });
  return { name: 'lobby-server', configureServer: (server) => {
      attach(server.httpServer);
      // Geänderte Regeln gelten ab der nächsten Verbindung, offene Lobbys enden damit.
      server.watcher.on('change', (file) => /[\\/](server|src[\\/]net)[\\/]/.test(file) && (ready = null));
    },
    configurePreviewServer: (server) => attach(server.httpServer) };
}
