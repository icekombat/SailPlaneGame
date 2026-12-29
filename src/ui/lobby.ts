import './lobby.css';
import { WEATHER } from '../air/weather';
import { LEVEL_IDS, LEVELS } from '../config/levels';
import { CLUB, PLANE_IDS } from '../config/planes';
import { REGION_IDS, REGIONS } from '../config/regions';
import { planeName } from '../meta/hangar';
import { load, save } from '../meta/storage';
import { COLORS, CODE_LENGTH, MAX_NAME, MAX_PLAYERS, readCode, readName, readSettings, type PlayerInfo, type Refusal, type Settings } from '../net/protocol';
import type { OnlineSession } from '../online/session';
import { showScreen } from './screens';

const NAME_KEY = 'sailplane.name';
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const loadName = () => readName(load(NAME_KEY));

export const REFUSALS: Record<Refusal | 'lost', string> = {
  unknown: 'Diese Lobby gibt es nicht. Stimmt der Code?',
  taken: 'Das hat gerade nicht geklappt. Versuch es noch einmal.',
  full: `In dieser Lobby sind schon ${MAX_PLAYERS} Leute.`,
  version: 'Ihr habt verschiedene Fassungen des Spiels. Ladet beide die Seite neu.',
  kicked: 'Du wurdest aus der Lobby entfernt.',
  idle: 'Die Lobby war lange ungenutzt und wurde geschlossen.',
  lost: 'Der Spielserver ist nicht zu erreichen. Allein und gegen Testpiloten kannst du trotzdem fliegen.',
};

const option = (value: string, text: string) => new Option(text, value);
const FIELDS = ['region', 'weather', 'level', 'plane'] as const;
const select = (name: (typeof FIELDS)[number]) => el<HTMLSelectElement>(`lobby-${name}`);

/** Einmal beim Laden: füllt die Listen und verbindet die Eingaben. */
export function initLobby(changed: (settings: Settings) => void): void {
  select('region').append(option('any', 'Überraschung'), ...REGION_IDS.map((id) => option(id, REGIONS[id].name)));
  select('weather').append(option('any', 'Überraschung'), ...Object.entries(WEATHER).map(([id, { name }]) => option(id, name)));
  select('level').append(...LEVEL_IDS.map((id) => option(id, LEVELS[id].name)));
  select('plane').append(...[CLUB, ...PLANE_IDS].map((id) => option(id, planeName(id as typeof CLUB))));
  for (const field of FIELDS) select(field).addEventListener('change', () => {
    const settings = readSettings(Object.fromEntries(FIELDS.map((f) => [f, select(f).value])));
    if (settings) changed(settings);
  });
  el<HTMLInputElement>('lobby-name').maxLength = MAX_NAME;
  // Tasten in den Feldern sind keine Flugbefehle. Escape bleibt „Zurück“.
  el('lobby').addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') e.stopPropagation();
    if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return;
    const code = el<HTMLInputElement>('lobby-code-in').value;
    el('lobby').querySelector<HTMLElement>(`[data-menu='${code ? 'lobby:join' : 'lobby:create'}']`)!.click();
  });
  el('lobby-copy').addEventListener('click', async () => {
    const link = inviteLink(el('lobby-code').textContent!);
    try {
      await navigator.clipboard.writeText(link);
      el('lobby-copy').textContent = 'Link kopiert';
    } catch {
      prompt('Diesen Link verschicken:', link);
    }
    setTimeout(() => (el('lobby-copy').textContent = 'Link kopieren'), 2000);
  });
}

export const inviteLink = (code: string) => `${location.origin}${location.pathname}#lobby=${code}`;
/** Code aus einem Einladungslink */
export const invited = () => readCode(/^#lobby=(.+)$/.exec(location.hash)?.[1] ?? '');
export const setInvite = (code: string | null) => history.replaceState(null, '', code ? `#lobby=${code}` : `${location.pathname}${location.search}`);

/** Name und Code aus den Feldern, oder null, wenn noch etwas fehlt. */
export function readEntry(withCode: boolean): { name: string; code: string | null } | null {
  const name = readName(el<HTMLInputElement>('lobby-name').value);
  const code = readCode(el<HTMLInputElement>('lobby-code-in').value);
  if (!name) {
    say('Wie heißt du? Ein Spitzname genügt.');
    el('lobby-name').focus();
    return null;
  }
  if (withCode && !code) {
    say(`Der Code hat ${CODE_LENGTH} Zeichen.`);
    el('lobby-code-in').focus();
    return null;
  }
  save(NAME_KEY, name);
  return { name, code };
}

const say = (text: string) => (el('lobby-note').textContent = text);

/** Eingang: Name, neue Lobby oder Code */
/** `keep`: Der getippte Code bleibt stehen, etwa um einen Tippfehler zu verbessern. */
export function showEntry(code: string | null, note = '', keep = false): void {
  el('lobby-room').hidden = true;
  el('lobby-entry').hidden = false;
  const name = el<HTMLInputElement>('lobby-name');
  name.value ||= loadName();
  const field = el<HTMLInputElement>('lobby-code-in');
  if (!keep) field.value = code ?? '';
  // Wer eingeladen ist, soll nicht aus Versehen eine eigene Lobby aufmachen.
  el('lobby').classList.toggle('invited', !!code);
  showScreen('lobby');
  say(note);
  (name.value ? el('lobby').querySelector<HTMLElement>(`[data-menu='${code ? 'lobby:join' : 'lobby:create'}']`)! : name).focus({ preventScroll: true });
}

export function showConnecting(): void {
  say('Verbinde …');
}

function row(p: PlayerInfo, me: number, host: number): HTMLLIElement {
  const li = document.createElement('li');
  li.className = `${p.here ? '' : 'away'} ${p.id === me ? 'me' : ''}`;
  const dot = document.createElement('i');
  dot.style.background = `rgb(${COLORS[p.color % COLORS.length].join(',')})`;
  const name = document.createElement('b');
  name.textContent = p.name;
  const note = document.createElement('span');
  note.textContent = [p.id === me && 'du', p.id === host && 'leitet die Lobby', !p.here && 'verbindet neu …', p.score && `${p.score.points} Punkte`].filter(Boolean).join(' · ');
  li.append(dot, name, note);
  if (me === host && p.id !== me) {
    const out = document.createElement('button');
    out.className = 'kick';
    out.dataset.menu = `lobby:kick-${p.id}`;
    out.textContent = 'Entfernen';
    out.setAttribute('aria-label', `${p.name} entfernen`);
    li.append(out);
  }
  return li;
}

/** Warteraum, bei jeder Änderung neu gefüllt */
export function fillRoom({ connection, lobby, up }: OnlineSession): void {
  if (!lobby) return;
  const first = el('lobby-room').hidden;
  el('lobby-entry').hidden = true;
  el('lobby-room').hidden = false;
  showScreen('lobby');
  el('lobby-code').textContent = connection.code;
  const host = connection.isHost;
  const running = lobby.phase === 'flight';
  el('lobby-players').replaceChildren(...lobby.players.map((p) => row(p, connection.id, lobby.host)));
  for (const field of FIELDS) {
    const box = select(field);
    box.disabled = !host || running;
    if (document.activeElement !== box || !host) box.value = lobby.settings[field];
  }
  const leader = lobby.players.find((p) => p.id === lobby.host)?.name ?? '';
  const start = el('lobby').querySelector<HTMLButtonElement>("[data-menu='lobby:start']")!;
  start.hidden = !host || running;
  say(!up ? 'Verbindung weg, ich verbinde neu …'
    : running ? 'Die Runde läuft noch. Bei der nächsten bist du dabei.'
      : !host ? `${leader} startet die Runde.`
        : lobby.players.length < 2 ? 'Schick den Link oder den Code an deine Freunde.' : 'Alle da? Dann los.');
  if (first) (host ? el('lobby-copy') : el('lobby').querySelector<HTMLElement>("[data-menu='lobby:leave']")!).focus({ preventScroll: true });
}

/** Große Zahl vor dem gemeinsamen Start. `null`: keine */
export function showCountdown(seconds: number | null): void {
  const box = el('countdown');
  box.hidden = seconds === null;
  const text = seconds === null ? '' : String(Math.ceil(seconds));
  if (seconds !== null && el('countdown-number').textContent !== text) el('countdown-number').textContent = text;
}
