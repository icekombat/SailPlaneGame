import { isWeather, type WeatherKind } from '../air/weather';
import { isLevel, type Level } from '../config/levels';
import { CLUB, isPlaneId, type PlaneChoice } from '../config/planes';
import { isRegion, type RegionId } from '../config/regions';
import type { LandingKind, RunResult } from '../core/state';

/**
 * Was Browser und Lobbyserver einander schicken. Beide Seiten nutzen genau diese Datei.
 * Der Server verwaltet nur die Runde, geflogen wird in jedem Browser selbst.
 */

export const MAX_PLAYERS = 8;
/** So lange läuft der Countdown, darin gleichen alle ihre Uhr ab. */
export const COUNTDOWN_MS = 6000;
/** So lange bleibt der Platz nach einem Verbindungsabbruch frei. */
/** So lange darf eine Leitung im Flug schweigen, danach gilt sie als abgerissen. Browser melden sich alle fünf Sekunden. */
export const SILENCE_MS = 12000;
/** Im Warteraum länger: In versteckten Tabs lassen Browser die Uhr nur einmal je Minute laufen. */
export const QUIET_MS = 90000;
export const GRACE_MS = 20_000;
/** Danach endet eine Runde auch ohne die letzte Landung. Ein Flugtag dauert gut vier Minuten. */
export const ROUND_MS = 420_000;
/** Ungenutzte Lobbys schließen, damit keine vergessene Seite den Server wach hält. */
export const IDLE_MS = 1_800_000;
export const MAX_NAME = 14;
/** Größte Nachricht, die der Server annimmt */
export const MAX_BYTES = 2048;

/** Ohne 0, O, 1, I und L, die man beim Vorlesen verwechselt */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 6;
export const newCode = (random: () => number): string =>
  Array.from({ length: CODE_LENGTH }, () => ALPHABET[Math.floor(random() * ALPHABET.length)]).join('');
/** Verzeiht Kleinbuchstaben und Leerzeichen, sonst null. */
export function readCode(text: string): string | null {
  const code = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return code.length === CODE_LENGTH && [...code].every((c) => ALPHABET.includes(c)) ? code : null;
}

/** Steuerzeichen und doppelte Leerzeichen weg, der Rest bleibt, wie er ist. */
export const readName = (text: unknown): string =>
  typeof text === 'string' ? [...text.replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, MAX_NAME).join('').trim() : '';

export interface Settings {
  region: RegionId | 'any';
  weather: WeatherKind | 'any';
  level: Level;
  plane: PlaneChoice;
}
export const FIRST_SETTINGS: Settings = { region: 'any', weather: 'any', level: 'pilot', plane: CLUB };

export function readSettings(v: unknown): Settings | null {
  if (typeof v !== 'object' || v === null) return null;
  const { region, weather, level, plane } = v as Record<string, unknown>;
  if (region !== 'any' && !isRegion(region)) return null;
  if (typeof weather !== 'string' || (weather !== 'any' && !isWeather(weather))) return null;
  if (!isLevel(level) || (plane !== CLUB && !isPlaneId(plane))) return null;
  return { region, weather, level, plane };
}

/** Was von einer Landung für die Rangliste zählt */
export type Score = Pick<RunResult, 'kind' | 'km' | 'points' | 'surface' | 'soft'>;
const KINDS: readonly LandingKind[] = ['airfield', 'outlanding', 'crash'];
const SURFACES: readonly RunResult['surface'][] = ['airfield', 'field', 'forest', 'village', 'ridge', 'heath', 'water'];

export function readScore(v: unknown): Score | null {
  if (typeof v !== 'object' || v === null) return null;
  const { kind, km, points, surface, soft } = v as Record<string, unknown>;
  if (!KINDS.includes(kind as LandingKind) || !SURFACES.includes(surface as Score['surface'])) return null;
  // Grob genug für jeden echten Flug, eng genug gegen Unsinn.
  if (typeof km !== 'number' || !(km >= 0 && km < 1000) || typeof points !== 'number' || !(points >= 0 && points < 100_000)) return null;
  return { kind: kind as LandingKind, km, points: Math.round(points), surface: surface as Score['surface'], soft: soft === true };
}

/** Lage eines Flugzeugs als Zahlenreihe, siehe remote.ts */
export type Pose = number[];
export const POSE_MAX = 24;
const isPose = (v: unknown): v is Pose => Array.isArray(v) && v.length > 0 && v.length <= POSE_MAX && v.every((n) => typeof n === 'number' && Number.isFinite(n));

export type ToServer =
  /** `flying`: Der eigene Flug dieser Runde läuft nach dem Abbruch noch. */
  | { t: 'join'; name: string; version: string; create?: boolean; token?: string; flying?: number }
  | { t: 'settings'; settings: Settings }
  | { t: 'start' }
  | { t: 'clock'; sent: number }
  | { t: 'pose'; round: number; pose: Pose }
  | { t: 'finish'; round: number; score: Score }
  /** Eigenen Flug aufgegeben */
  | { t: 'quit'; round: number }
  | { t: 'kick'; id: number }
  | { t: 'leave' };

/** Liest, was ein Browser schickt. Alles, was nicht genau passt, ist null. */
export function readMessage(raw: unknown): ToServer | null {
  if (typeof raw !== 'string' || raw.length > MAX_BYTES) return null;
  let m: any;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof m !== 'object' || m === null) return null;
  const round = Number.isInteger(m.round) ? (m.round as number) : null;
  switch (m.t) {
    case 'join': {
      const name = readName(m.name);
      if (!name || typeof m.version !== 'string' || m.version.length > 64) return null;
      const token = typeof m.token === 'string' && m.token.length <= 64 ? m.token : undefined;
      return { t: 'join', name, version: m.version, create: m.create === true, token, flying: Number.isInteger(m.flying) ? m.flying : undefined };
    }
    case 'settings': {
      const settings = readSettings(m.settings);
      return settings && { t: 'settings', settings };
    }
    case 'clock': return typeof m.sent === 'number' && Number.isFinite(m.sent) ? { t: 'clock', sent: m.sent } : null;
    case 'pose': return round !== null && isPose(m.pose) ? { t: 'pose', round, pose: m.pose } : null;
    case 'finish': {
      const score = readScore(m.score);
      return round !== null && score ? { t: 'finish', round, score } : null;
    }
    case 'quit': return round !== null ? { t: 'quit', round } : null;
    case 'kick': return Number.isInteger(m.id) ? { t: 'kick', id: m.id } : null;
    case 'start': return { t: 'start' };
    case 'leave': return { t: 'leave' };
    default: return null;
  }
}

export interface PlayerInfo {
  id: number;
  name: string;
  /** Nummer der Farbe, siehe COLORS */
  color: number;
  /** Verbindung steht gerade */
  here: boolean;
  /** Fliegt in der laufenden Runde mit */
  flying: boolean;
  /** Ergebnis der laufenden oder letzten Runde */
  score: Score | null;
  /** Ohne Wertung ausgeschieden */
  out: boolean;
}

export interface Round {
  number: number;
  seed: number;
  settings: Settings;
  /** Serverzeit, zu der die Winde anzieht */
  startAt: number;
}

export interface LobbyState {
  /** `waiting`: Noch keine Runde, oder die letzte ist vorbei. */
  phase: 'waiting' | 'flight';
  host: number;
  settings: Settings;
  players: PlayerInfo[];
  round: Round | null;
}

/** `unknown`: Diese Lobby gibt es nicht. `taken`: Der gewürfelte Code gehört schon jemandem. */
export type Refusal = 'unknown' | 'taken' | 'full' | 'version' | 'kicked' | 'idle';

export type ToClient =
  | { t: 'welcome'; id: number; token: string }
  | { t: 'lobby'; lobby: LobbyState }
  | { t: 'clock'; sent: number; server: number }
  | { t: 'pose'; id: number; round: number; pose: Pose }
  | { t: 'refused'; why: Refusal };

export const COLORS: readonly (readonly [number, number, number])[] = [
  [255, 160, 80], [96, 190, 255], [255, 98, 120], [150, 220, 90], [255, 216, 77], [200, 140, 255], [80, 222, 196], [255, 140, 205],
];
