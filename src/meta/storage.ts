import { isLevel, type Level } from '../config/levels';

/** Einziger Zugang zum Speicher des Browsers. Verträgt gesperrten Speicher und kaputte Daten. */

const BEST_KEY = 'sailplane.best';
const DAILY_KEY = 'sailplane.daily';
const BADGES_KEY = 'sailplane.badges';
const LEVEL_KEY = 'sailplane.level';

/** Jede Stufe hat eigene Bestwerte. Die leichteste behält die Schlüssel von früher. */
const keyFor = (key: string, level: Level) => (level === 'easy' ? key : `${key}:${level}`);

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

export function loadBest(level: Level): number {
  const best = load(keyFor(BEST_KEY, level));
  return isScore(best) ? best : 0;
}

/** Liefert true bei neuer Bestleistung. */
export function saveBest(points: number, level: Level): boolean {
  if (points <= loadBest(level)) return false;
  save(keyFor(BEST_KEY, level), points);
  return true;
}

/** Beste Wertung je Tag, Schlüssel wie 2026-05-31. */
export function loadDaily(level: Level): Record<string, number> {
  const stored = load(keyFor(DAILY_KEY, level));
  if (typeof stored !== 'object' || stored === null) return {};
  return Object.fromEntries(Object.entries(stored).filter(([day, points]) => /^\d{4}-\d\d-\d\d$/.test(day) && isScore(points)));
}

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
