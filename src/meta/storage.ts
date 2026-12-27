import { isWeather, type WeatherKind } from '../air/weather';
import { readCustom, type Custom } from '../air/custom';
import { CLUB, type PlaneChoice } from '../config/planes';
import { isRegion, REGION_IDS, type RegionId } from '../config/regions';
import { isLevel, type Level } from '../config/levels';

/** Einziger Zugang zum Speicher des Browsers. Verträgt gesperrten Speicher und kaputte Daten. */

/**
 * Seit die Luft fairer ist, sind die Tage andere. Bestwerte zählen deshalb neu, die alten
 * bleiben unter ihren früheren Schlüsseln liegen.
 */
const BEST_KEY = 'sailplane.best2';
const DAILY_KEY = 'sailplane.daily2';
const OLD_BEST_KEY = 'sailplane.best';
const OLD_DAILY_KEY = 'sailplane.daily';
const BADGES_KEY = 'sailplane.badges';
const LEVEL_KEY = 'sailplane.level';
/** Schon überflogene Wahrzeichen */
const SIGHTS_KEY = 'sailplane.sights';
const SCHOOL_KEY = 'sailplane.school';
const TRIES_KEY = 'sailplane.school-tries';
const WISH_KEY = 'sailplane.free';

/** Was man sich für den freien Flug ausgesucht hat, ohne Wetter entscheidet der Zufall. */
export interface Wish {
  region: RegionId;
  weather: WeatherKind | null;
  /** Eigenes Wetter. Ist es gesetzt, gilt es statt der Wetterkarte. */
  custom?: Custom | null;
}

/** Jede Stufe hat eigene Bestwerte. Die leichteste behält die Schlüssel von früher. */
const keyFor = (key: string, level: Level) => (level === 'easy' ? key : `${key}:${level}`);

/** Mit einer eta kommt man weiter als mit einem Baby. Das Vereinsflugzeug behält die Schlüssel von früher. */
export const planeKey = (plane: PlaneChoice) => (plane === CLUB ? '' : `:${plane}`);

/** Auch jede Region hat eigene Bestleistungen. Die Rhön ist die Landschaft von früher. */
const bestKey = (level: Level, region: RegionId, plane: PlaneChoice) => keyFor(BEST_KEY, level) + (region === 'rhoen' ? '' : `:${region}`) + planeKey(plane);

/** Was sich nicht speichern ließ, gilt wenigstens bis zum Schließen der Seite. */
const unsaved = new Map<string, string>();

export function load(key: string): unknown {
  try {
    const text = unsaved.get(key) ?? localStorage.getItem(key);
    return text === null ? null : JSON.parse(text);
  } catch {
    return null;
  }
}

/** Liefert false, wenn der Wert nur bis zum Schließen der Seite hält. */
export function save(key: string, value: unknown): boolean {
  const text = JSON.stringify(value);
  try {
    localStorage.setItem(key, text);
    unsaved.delete(key);
    return true;
  } catch {
    unsaved.set(key, text);
    return false;
  }
}

const isScore = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

export function loadBest(level: Level, region: RegionId, plane: PlaneChoice = CLUB): number {
  const best = load(bestKey(level, region, plane));
  return isScore(best) ? best : 0;
}

/** Der beste Flug überhaupt in dieser Stufe mit diesem Muster. */
export const bestAnywhere = (level: Level, plane?: PlaneChoice) => Math.max(...REGION_IDS.map((id) => loadBest(level, id, plane)));

/** Liefert true bei neuer Bestleistung. */
export function saveBest(points: number, level: Level, region: RegionId, plane: PlaneChoice = CLUB): boolean {
  if (points <= loadBest(level, region, plane)) return false;
  save(bestKey(level, region, plane), points);
  return true;
}

/** Der beste Flug dieser Stufe aus der Zeit vor der Umstellung, denn Verdientes bleibt verdient. */
export function oldBest(level: Level): number {
  const keys = REGION_IDS.map((region) => keyFor(OLD_BEST_KEY, level) + (region === 'rhoen' ? '' : `:${region}`));
  return Math.max(0, ...keys.map(load).filter(isScore));
}

const scoresAt = (key: string): Record<string, number> => {
  const stored = load(key);
  if (typeof stored !== 'object' || stored === null) return {};
  return Object.fromEntries(Object.entries(stored).filter(([day, points]) => /^\d{4}-\d\d-\d\d$/.test(day) && isScore(points)));
};

/** Beste Wertung je Tag, Schlüssel wie 2026-05-31. */
export const loadDaily = (level: Level) => scoresAt(keyFor(DAILY_KEY, level));

/** Alle geflogenen Tage, auch die vor der Umstellung: Für die Serie zählt jeder. */
export const loadDays = (level: Level) => ({ ...scoresAt(keyFor(OLD_DAILY_KEY, level)), ...loadDaily(level) });

export function saveDaily(day: string, points: number, level: Level): void {
  const scores = loadDaily(level);
  save(keyFor(DAILY_KEY, level), { ...scores, [day]: Math.max(points, scores[day] ?? 0) });
}

/** Zuletzt gewählte Stufe. */
export function loadLevel(): Level {
  const level = load(LEVEL_KEY);
  return isLevel(level) ? level : 'easy';
}

export const saveLevel = (level: Level) => save(LEVEL_KEY, level);

export function loadWish(): Wish {
  const stored = load(WISH_KEY) as Partial<Record<keyof Wish, unknown>> | null;
  const region = stored?.region;
  const weather = stored?.weather;
  const custom = readCustom(stored?.custom);
  return { region: isRegion(region) ? region : 'rhoen', weather: typeof weather === 'string' && isWeather(weather) ? weather : null, ...(custom && { custom }) };
}

export const saveWish = (wish: Wish) => save(WISH_KEY, wish);

export function loadSights(): Set<string> {
  const stored = load(SIGHTS_KEY);
  return new Set(Array.isArray(stored) ? stored.filter((id) => typeof id === 'string') : []);
}

/** Liefert true, wenn das Wahrzeichen neu entdeckt ist. */
export function saveSight(id: string): boolean {
  const seen = loadSights();
  if (seen.has(id)) return false;
  save(SIGHTS_KEY, [...seen, id]);
  return true;
}

/** Geschaffte Lektionen der Flugschule */
export function loadLessons(): Set<string> {
  const stored = load(SCHOOL_KEY);
  return new Set(Array.isArray(stored) ? stored.filter((id) => typeof id === 'string') : []);
}

export function saveLesson(...ids: string[]): void {
  save(SCHOOL_KEY, [...new Set([...loadLessons(), ...ids])]);
}

/** Fehlversuche je Lektion. Nach einigen geht es trotzdem weiter. */
export function loadTries(): Record<string, number> {
  const stored = load(TRIES_KEY);
  if (typeof stored !== 'object' || stored === null) return {};
  return Object.fromEntries(Object.entries(stored).filter((e): e is [string, number] => typeof e[1] === 'number'));
}

export function saveTry(id: string): void {
  const tries = loadTries();
  save(TRIES_KEY, { ...tries, [id]: (tries[id] ?? 0) + 1 });
}

export function loadBadges(): Set<string> {
  const stored = load(BADGES_KEY);
  return new Set(Array.isArray(stored) ? stored.filter((id) => typeof id === 'string') : []);
}

/** Liefert true, wenn das Abzeichen neu ist. */
export function saveBadge(id: string): boolean {
  const badges = loadBadges();
  if (badges.has(id)) return false;
  save(BADGES_KEY, [...badges, id]);
  return true;
}
