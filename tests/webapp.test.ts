import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { shareTags, singleFile } from '../scripts/vite-plugins';
import { canWorkOffline } from '../src/webapp/offline';

const root = join(import.meta.dirname, '..');
const read = (path: string) => readFileSync(join(root, path));

describe('Fertiges Spiel', () => {
  const pack = (html: string, files: Record<string, unknown>) => {
    const bundle: Record<string, any> = { 'index.html': { type: 'asset', source: html }, ...files };
    (singleFile().generateBundle as any)({}, bundle);
    return bundle;
  };
  const script = { type: 'chunk', fileName: 'assets/a.js', code: 'const x = "$& </script>";' };
  const style = { type: 'asset', fileName: 'assets/a.css', source: 'b{}' };

  it('ist eine einzige Seite', () => {
    const bundle = pack('<link rel="stylesheet" crossorigin href="./assets/a.css"><script type="module" crossorigin src="./assets/a.js"></script>', { 'assets/a.js': script, 'assets/a.css': style });
    expect(Object.keys(bundle)).toEqual(['index.html']);
    expect(bundle['index.html'].source).toBe('<style>b{}</style><script type="module">const x = "$& <\\/script>";</script>');
  });

  it('bricht den Build ab, statt ein Stück zu verlieren', () => {
    expect(() => pack('<p>ohne Skript</p>', { 'assets/a.js': script })).toThrow('assets/a.js');
  });

  it('nennt eine Adresse für die Vorschau nur, wenn eine bekannt ist', () => {
    expect(shareTags(undefined)).toEqual([]);
    expect(shareTags('')).toEqual([]);
    expect(() => shareTags('beispiel.de')).toThrow('SITE_URL');
    const image = shareTags('https://beispiel.de/spiel').find((t) => t.attrs?.property === 'og:image');
    expect(image?.attrs?.content).toBe('https://beispiel.de/spiel/vorschau.jpg');
    expect(existsSync(join(root, 'public/vorschau.jpg'))).toBe(true);
  });
});

describe('Webapp', () => {
  const manifest = JSON.parse(read('public/manifest.webmanifest').toString());

  it('hat ein Manifest, das auch im Unterordner stimmt', () => {
    expect(manifest).toMatchObject({ name: 'Endanflug', start_url: './', scope: './', display: 'standalone', orientation: 'any' });
    expect(manifest.icons.map((i: { purpose: string }) => i.purpose)).toContain('maskable');
  });

  it('hat Symbole in den angegebenen Größen', () => {
    const icons = [...manifest.icons, { src: './apple-touch-icon.png', sizes: '180x180' }] as Array<{ src: string; sizes: string }>;
    for (const { src, sizes } of icons) {
      expect(src).toMatch(/^\.\//);
      const png = read(`public/${src}`);
      expect(png.toString('latin1', 1, 4)).toBe('PNG');
      expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(sizes);
    }
  });

  it('arbeitet nie bei einer lokalen Datei offline', () => {
    expect(canWorkOffline('file:', '')).toBe(false);
    expect(canWorkOffline('http:', '192.168.0.5')).toBe(false);
    expect(canWorkOffline('http:', 'localhost')).toBe(true);
    expect(canWorkOffline('https:', 'beispiel.de')).toBe(true);
  });
});

describe('Service Worker', () => {
  const HOME = 'https://beispiel.de/spiel/';

  /** Lädt sw.js in eine nachgebaute Umgebung. `net` spielt das Netz, null heißt offline. */
  function worker() {
    const stores = new Map<string, Map<string, Response>>();
    const listeners: Record<string, (event: any) => void> = {};
    const net = { answer: async (_url: string): Promise<Response> => new Response('neu') };
    class LocalRequest extends Request {
      constructor(input: string | Request, init?: RequestInit) {
        super(typeof input === 'string' ? new URL(input, HOME) : input, init);
      }
    }
    const open = async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name)!;
      return {
        addAll: async (all: Request[]) => { for (const r of all) store.set(r.url, await net.answer(r.url)); },
        put: async (key: string, r: Response) => void store.set(key, r),
        match: async (key: string) => store.get(key)?.clone(),
      };
    };
    runInNewContext(read('public/sw.js').toString(), {
      self: { location: new URL('sw.js', HOME), skipWaiting() {}, clients: { claim: async () => {} }, addEventListener: (type: string, run: (event: any) => void) => (listeners[type] = run) },
      caches: { open, keys: async () => [...stores.keys()], delete: async (name: string) => stores.delete(name) },
      fetch: (request: Request) => net.answer(request.url),
      Request: LocalRequest, URL, Promise, setTimeout,
    });
    const run = async (type: string, extra = {}) => {
      const waits: Promise<unknown>[] = [];
      let answer: Promise<Response> | undefined;
      listeners[type]({ waitUntil: (p: Promise<unknown>) => waits.push(p), respondWith: (p: Promise<Response>) => (answer = p), ...extra });
      return { done: Promise.all(waits), text: answer ? answer.then((r) => r.text()) : undefined };
    };
    return { net, stores, run, get: (path: string) => run('fetch', { request: new Request(new URL(path, HOME)) }) };
  }
  const offline = async () => { throw new TypeError('offline'); };
  afterEach(() => vi.useRealTimers());

  it('holt neue Fassungen aus dem Netz und startet ohne Netz mit der letzten', async () => {
    const w = worker();
    await (await w.run('install')).done;
    w.net.answer = async () => new Response('Fassung 2');
    const online = await w.get('./');
    expect(await online.text).toBe('Fassung 2');
    await online.done;
    w.net.answer = offline;
    expect(await (await w.get('./?seed=7&region=alpen')).text).toBe('Fassung 2');
    expect(await (await w.get('index.html')).text).toBe('Fassung 2');
  });

  it('merkt sich keine Fehlerseiten', async () => {
    const w = worker();
    await (await w.run('install')).done;
    w.net.answer = async () => new Response('kaputt', { status: 503 });
    const broken = await w.get('./');
    expect(await broken.text).toBe('neu');
    await broken.done;
    w.net.answer = offline;
    expect(await (await w.get('./')).text).toBe('neu');
  });

  it('wartet nicht ewig auf ein lahmes Netz', async () => {
    vi.useFakeTimers();
    const w = worker();
    await (await w.run('install')).done;
    w.net.answer = () => new Promise(() => {});
    const slow = await w.get('./');
    await vi.advanceTimersByTimeAsync(4100);
    expect(await slow.text).toBe('neu');
  });

  it('lässt alles andere in Ruhe und räumt nur Eigenes weg', async () => {
    const w = worker();
    expect((await w.get('andere-seite.html')).text).toBeUndefined();
    expect((await w.get('https://anderswo.de/')).text).toBeUndefined();
    w.stores.set('endanflug-0', new Map());
    w.stores.set('fremd', new Map());
    await (await w.run('activate')).done;
    expect([...w.stores.keys()]).toEqual(['fremd']);
  });
});

describe('Wacher Bildschirm', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });
  const settled = () => new Promise((resolve) => setTimeout(resolve, 5));

  it('hält ihn nur während des Flugs wach und fragt nach dem Zurückkehren neu', async () => {
    const locks: Array<{ released: boolean; release(): Promise<void> }> = [];
    const request = vi.fn(async () => {
      const lock = { released: false, release: async () => void (lock.released = true) };
      locks.push(lock);
      return lock;
    });
    vi.stubGlobal('navigator', { wakeLock: { request } });
    const { keepAwake } = await import('../src/webapp/awake');
    for (let i = 0; i < 5; i++) keepAwake(true);
    await settled();
    expect(request).toHaveBeenCalledTimes(1);
    // Der Browser löst die Sperre beim Wechsel der App, das Spiel pausiert.
    locks[0].released = true;
    keepAwake(false);
    keepAwake(true);
    await settled();
    expect(request).toHaveBeenCalledTimes(2);
    keepAwake(false);
    await settled();
    expect(locks[1].released).toBe(true);
  });

  it('kommt ohne Unterstützung oder Erlaubnis aus', async () => {
    vi.stubGlobal('navigator', {});
    const { keepAwake } = await import('../src/webapp/awake');
    expect(() => keepAwake(true)).not.toThrow();
    keepAwake(false);
    vi.stubGlobal('navigator', { wakeLock: { request: async () => { throw new Error('Energiesparen'); } } });
    keepAwake(true);
    await settled();
    expect(() => keepAwake(false)).not.toThrow();
  });
});
