import { afterEach, describe, expect, it, vi } from 'vitest';
import { Room, type Line } from '../server/room';
import worker, { Lobby } from '../server/worker';
import { COUNTDOWN_MS, FIRST_SETTINGS, GRACE_MS, IDLE_MS, MAX_PLAYERS, newCode, readCode, readMessage, readName, ROUND_MS, SILENCE_MS, type LobbyState, type ToClient, type ToServer } from '../src/net/protocol';

const score = (points: number) => ({ kind: 'airfield', km: points / 20, points, surface: 'airfield', soft: true }) as const;

function setup() {
  const clock = { now: 1_000_000 };
  let tokens = 0;
  const online = new Set<() => void>();
  const room = new Room(() => clock.now, () => 0.42, () => `geheim-${++tokens}`);
  const visit = (name: string, extra: Partial<Extract<ToServer, { t: 'join' }>> = {}) => {
    const got: ToClient[] = [];
    const line: Line & { closed: boolean } = { closed: false, send: (text) => void got.push(JSON.parse(text)), close: () => { line.closed = true; } };
    const say = (m: ToServer) => room.receive(line, JSON.stringify(m));
    say({ t: 'join', name, version: 'a', ...extra });
    const pulse = () => { if (!line.closed) say({ t: 'clock', sent: 0 }); };
    online.add(pulse);
    const last = <T extends ToClient['t']>(t: T) => got.filter((m) => m.t === t).at(-1) as Extract<ToClient, { t: T }> | undefined;
    return { got, line, say, last, get lobby(): LobbyState { return last('lobby')!.lobby; }, get id() { return last('welcome')!.id; }, get token() { return last('welcome')!.token; }, drop: () => { online.delete(pulse); room.lost(line); }, vanish: () => void online.delete(pulse) };
  };
  const wait = (ms: number) => {
    for (const end = clock.now + ms; clock.now < end;) {
      clock.now += 1000;
      // Wie der Browser: alle fünf Sekunden ein Lebenszeichen
      if (clock.now % 5000 === 0) for (const pulse of online) pulse();
      room.tick();
    }
  };
  return { room, clock, visit, wait };
}

describe('Lobby', () => {
  it('erstellen, beitreten, und alle sehen dieselben Namen', () => {
    const { visit } = setup();
    const a = visit('Ada', { create: true });
    const b = visit('Ada');
    expect(a.lobby).toEqual(b.lobby);
    expect(b.lobby.players.map((p) => p.name)).toEqual(['Ada', 'Ada 2']);
    expect(new Set(b.lobby.players.map((p) => p.color)).size).toBe(2);
    expect(b.lobby.host).toBe(a.id);
    // Den geheimen Schlüssel sieht nur der Besitzer.
    expect(JSON.stringify(b.got)).not.toContain(a.token);
  });

  it('weist ab: unbekannte, vergebene und volle Lobby, andere Fassung', () => {
    expect(setup().visit('Ada').last('refused')?.why).toBe('unknown');
    const { visit } = setup();
    visit('Ada', { create: true });
    expect(visit('Bo', { create: true }).last('refused')?.why).toBe('taken');
    expect(visit('Bo', { version: 'b' }).last('refused')?.why).toBe('version');
    for (let i = 1; i < MAX_PLAYERS; i++) expect(visit(`P${i}`).last('welcome')).toBeDefined();
    const late = visit('Zu spät');
    expect(late.last('refused')?.why).toBe('full');
    expect(late.line.closed).toBe(true);
  });

  it('wer ohne Abschied verschwindet, scheidet aus und hält niemanden auf', () => {
    const { visit, wait } = setup();
    const a = visit('Ada', { create: true });
    const b = visit('Bo');
    a.say({ t: 'start' });
    wait(COUNTDOWN_MS + 4000);
    a.vanish();
    wait(SILENCE_MS + 6000);
    expect(a.line.closed).toBe(true);
    expect(b.lobby.players[0]).toMatchObject({ here: false, out: false });
    wait(GRACE_MS);
    expect(b.lobby.players[0].out).toBe(true);
    b.say({ t: 'finish', round: 1, score: score(500) });
    expect(b.lobby.phase).toBe('waiting');
    wait(2000);
    expect(b.lobby.host).toBe(b.id);
  });

  it('wartet auf langsame Anmeldungen, aber nicht ewig', () => {
    const { room, wait } = setup();
    let closed = false;
    room.open({ send: () => {}, close: () => { closed = true; } });
    wait(5000);
    expect(room.deserted).toBe(false);
    wait(SILENCE_MS);
    expect([closed, room.deserted]).toEqual([true, true]);
  });

  it('nur die Leitung stellt ein, startet und entfernt', () => {
    const { visit } = setup();
    const a = visit('Ada', { create: true });
    const b = visit('Bo');
    const wish = { ...FIRST_SETTINGS, region: 'alpen' } as const;
    b.say({ t: 'settings', settings: wish });
    b.say({ t: 'start' });
    b.say({ t: 'kick', id: a.id });
    expect(a.lobby).toMatchObject({ phase: 'waiting', settings: { region: 'any' } });
    expect(a.lobby.players).toHaveLength(2);
    a.say({ t: 'settings', settings: wish });
    expect(b.lobby.settings.region).toBe('alpen');
    a.say({ t: 'kick', id: b.id });
    expect(b.last('refused')?.why).toBe('kicked');
    expect(a.lobby.players).toHaveLength(1);
  });

  it('Runde: gemeinsamer Start, Lagen gehen an die anderen, Landungen zählen einmal', () => {
    const { visit, clock } = setup();
    const a = visit('Ada', { create: true });
    const b = visit('Bo');
    a.say({ t: 'start' });
    a.say({ t: 'start' });
    expect(b.lobby).toMatchObject({ phase: 'flight', round: { number: 1, startAt: clock.now + COUNTDOWN_MS } });
    a.say({ t: 'pose', round: 1, pose: [1, 2, 3] });
    a.say({ t: 'pose', round: 7, pose: [9] });
    expect(b.got.filter((m) => m.t === 'pose')).toEqual([{ t: 'pose', id: a.id, round: 1, pose: [1, 2, 3] }]);
    expect(a.last('pose')).toBeUndefined();
    const late = visit('Cleo');
    expect(late.lobby.players.map((p) => p.flying)).toEqual([true, true, false]);
    a.say({ t: 'finish', round: 1, score: score(500) });
    a.say({ t: 'finish', round: 1, score: score(9000) });
    expect(a.lobby.phase).toBe('flight');
    b.say({ t: 'finish', round: 1, score: score(700) });
    expect(late.lobby.phase).toBe('waiting');
    expect(late.lobby.players.map((p) => p.score?.points ?? null)).toEqual([500, 700, null]);
    a.say({ t: 'start' });
    expect(b.lobby).toMatchObject({ round: { number: 2 } });
    expect(b.lobby.players.every((p) => p.flying && !p.score && !p.out)).toBe(true);
    b.say({ t: 'finish', round: 1, score: score(1) });
    expect(a.lobby.players[1].score).toBeNull();
  });

  it('kurz weg: gleicher Platz und gleiche Leitung, der Flug läuft weiter', () => {
    const { visit, wait } = setup();
    const a = visit('Ada', { create: true });
    const b = visit('Bo');
    a.say({ t: 'start' });
    a.drop();
    wait(GRACE_MS / 2);
    expect(b.lobby.players[0]).toMatchObject({ here: false, out: false });
    const again = visit('Ada', { token: a.token, flying: 1 });
    expect(again.id).toBe(a.id);
    expect(again.lobby.host).toBe(a.id);
    again.say({ t: 'finish', round: 1, score: score(300) });
    expect(b.lobby.players[0].score?.points).toBe(300);
  });

  it('nach dem Neuladen im Flug geht es ohne Wertung weiter, nicht von vorn', () => {
    const { visit } = setup();
    const a = visit('Ada', { create: true });
    const b = visit('Bo');
    a.say({ t: 'start' });
    b.drop();
    visit('Bo', { token: b.token });
    expect(a.lobby.players[1]).toMatchObject({ here: true, out: true });
  });

  it('lange weg: ausgeschieden, danach ist der Platz frei und jemand anders führt', () => {
    const { visit, wait } = setup();
    const a = visit('Ada', { create: true });
    const b = visit('Bo');
    a.say({ t: 'start' });
    a.drop();
    wait(GRACE_MS + 2000);
    expect(b.lobby.players[0]).toMatchObject({ out: true });
    b.say({ t: 'finish', round: 1, score: score(100) });
    wait(2000);
    expect(b.lobby.players.map((p) => p.name)).toEqual(['Bo']);
    expect(b.lobby).toMatchObject({ host: b.id, phase: 'waiting' });
  });

  it('eine Runde endet spätestens nach dem Zeitlimit, vergessene Lobbys schließen', () => {
    const { visit, wait, room } = setup();
    const a = visit('Ada', { create: true });
    a.say({ t: 'start' });
    wait(COUNTDOWN_MS + ROUND_MS + 2000);
    expect(a.lobby.phase).toBe('waiting');
    expect(a.lobby.players[0].out).toBe(true);
    wait(IDLE_MS + 2000);
    expect(a.last('refused')?.why).toBe('idle');
    expect(room.deserted).toBe(true);
  });

  it('wer mit Meldungen flutet, wird gebremst', () => {
    const { visit } = setup();
    const a = visit('Ada', { create: true });
    const b = visit('Bo');
    a.say({ t: 'start' });
    for (let i = 0; i < 500; i++) a.say({ t: 'pose', round: 1, pose: [i] });
    expect(b.got.filter((m) => m.t === 'pose').length).toBeLessThan(80);
  });

  it('liest nur, was genau passt', () => {
    for (const bad of ['', '{', 'null', '[]', '{"t":"x"}', '{"t":"join","name":"  ","version":"a"}', '{"t":"pose","round":1,"pose":["a"]}', '{"t":"pose","round":1,"pose":[null]}',
      `{"t":"pose","round":1,"pose":[${Array(99).fill(1)}]}`, '{"t":"finish","round":1,"score":{"kind":"sieg","km":1,"points":1,"surface":"field"}}', '{"t":"finish","round":1,"score":{"kind":"crash","km":1,"points":1e9,"surface":"field"}}',
      '{"t":"settings","settings":{"region":"toString","weather":"any","level":"easy","plane":"club"}}', `"${'x'.repeat(5000)}"`, 5, undefined]) expect(readMessage(bad), String(bad)).toBeNull();
    expect(readName('  Ada\n\u0000 von   Welt und noch viel mehr ')).toBe('Ada von Welt u');
    expect(readCode(' abc-d2e ')).toBe('ABCD2E');
    expect(readCode('ABCD0E')).toBeNull();
    expect(readCode(newCode(Math.random))).not.toBeNull();
  });
});

describe('Hülle für Cloudflare', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lässt nur die eigene Seite herein und reicht Nachrichten durch', async () => {
    const names: unknown[] = [];
    const env = { ALLOWED_ORIGINS: 'https://spiel.example, https://zwei.example', LOBBY: { idFromName: (n: string) => (names.push(n), n), get: () => ({ fetch: async () => new Response('drin') }) } };
    const ask = (path: string, headers: Record<string, string>) => worker.fetch(new Request(`https://server.example${path}`, { headers }), env);
    // Node lässt „Upgrade“ in Request zu, der Browser setzt es selbst.
    expect((await ask('/', {})).status).toBe(404);
    expect((await ask('/lobby/ABCD2E', {})).status).toBe(426);
    expect((await ask('/lobby/ABCD2E', { Upgrade: 'websocket', Origin: 'https://fremd.example' })).status).toBe(403);
    expect(await (await ask('/lobby/abcd2e', { Upgrade: 'websocket', Origin: 'https://zwei.example' })).text()).toBe('drin');
    expect(names).toEqual(['ABCD2E']);
  });

  it('eine Lobby spricht über ihre Verbindungen', async () => {
    const sent: string[] = [];
    const handlers: Record<string, (e: { data?: unknown }) => void> = {};
    const here = { accept: vi.fn(), send: (text: string) => void sent.push(text), close: vi.fn(), addEventListener: (type: string, h: (e: { data?: unknown }) => void) => void (handlers[type] = h) };
    vi.stubGlobal('WebSocketPair', class { 0 = {}; 1 = here; });
    vi.stubGlobal('Response', class { constructor(readonly body: unknown, readonly init: { status: number }) {} });
    vi.useFakeTimers();
    const lobby = new Lobby();
    expect(((await lobby.fetch()) as unknown as { init: { status: number } }).init.status).toBe(101);
    expect(here.accept).toHaveBeenCalled();
    handlers.message({ data: JSON.stringify({ t: 'join', name: 'Ada', version: 'a', create: true }) });
    expect(sent.map((text) => JSON.parse(text).t)).toEqual(['welcome', 'lobby']);
    handlers.close({});
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(GRACE_MS + 3000);
    // Eine leere Lobby hält keine Uhr mehr am Laufen.
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });
});
