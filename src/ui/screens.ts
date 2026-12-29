import { WEATHER, type WeatherKind } from '../air/weather';
import { REGIONS, type RegionId } from '../config/regions';
import { LEVEL_IDS, LEVELS, type Level } from '../config/levels';
import type { RunResult } from '../core/state';
import { BADGES, type Badge } from '../meta/badges';
import { LESSONS, type LessonId } from '../school/lessons';
import type { Wish } from '../meta/storage';
import type { Surface } from '../world/world';
import { clockText, km } from './format';
import { fillTable } from './table';
import { fillLevelInfo } from './level-info';

const TITLES = { airfield: 'Am Platz gelandet', outlanding: 'Außenlandung', crash: 'Bruchlandung' } as const;
const TEXTS = {
  airfield: 'Sauber heimgebracht. Der Bonus gehört dir.',
  outlanding: 'Heil auf dem Acker. Die Strecke zählt, der Bonus ist weg.',
} as const;
const CRASHES: Record<Surface, string> = {
  heath: 'In der Heide liegen Findlinge, da kann man nicht landen.',
  water: 'Das war nasser als geplant. Auf Wasser kann man nicht landen.',
  forest: 'Im Wald kann man nicht landen.',
  village: 'Zwischen Häusern kann man nicht landen.',
  ridge: 'Am Hang kann man nicht landen.',
  field: 'Zu hart aufgesetzt: Kurz vor dem Boden abfangen.',
  airfield: 'Zu hart aufgesetzt: Kurz vor dem Boden abfangen.',
};

export type MenuChoice = 'takeoff' | 'hangar' | 'daily' | 'free' | 'badges' | 'info' | 'back' | 'again' | 'resume' | 'new' | 'title' | 'go' | 'surprise' | 'school' | 'fly' | 'demo' | 'workshop-done' | 'leave' | 'tour' | `tour:${string}` | 'import' | `import:${string}` | 'report' | 'share' | `race:${string}` | `lobby:${string}` | `plane:${string}` | `ballast:${string}` | `lesson:${LessonId}` | 'exam' | 'retry' | `answer:${number}` | Level | `region:${RegionId}` | `weather:${WeatherKind | 'any'}` | `custom:${string}` | `season:${string}`;

export interface TitleInfo {
  /** Was das startbereite Flugzeug fliegt */
  next: string;
  /** Flugzeug für den freien Flug */
  plane: string;
  dailyDate: string;
  dailyWeather: WeatherKind;
  dailyRegion: RegionId;
  /** null = heute noch nicht geflogen */
  dailyBest: number | null;
  streak: number;
  /** Nur wenn die Adresse eine bestimmte Strecke nennt */
  fixedSeed: number | null;
  best: number;
  /** Womit die Bestleistung gelang, leer beim Vereinsflugzeug */
  bestPlane: string;
  badges: number;
  lessons: number;
  level: Level;
}

export interface ResultInfo {
  level: Level;
  region: RegionId;
  /** Gewähltes Muster, leer beim Vereinsflugzeug */
  plane: string;
  newBest: boolean;
  best: number;
  newRouteBest: boolean;
  /** 0 = auf dieser Strecke gibt es noch keine Wertung */
  routeBest: number;
  badges: Badge[];
  /** So weit flog der echte Flug, gegen den es ging. Solche Runden zählen nicht für die Bestwerte. */
  rivalKm?: number;
  /** Selbst gestelltes Wetter zählt ebenfalls nicht. */
  custom?: boolean;
  /** Ein Platz wurde überflogen und die Landung misslang: Von dort darf man weiterüben. */
  resume?: boolean;
  /** Dieser Flug war schon Übung und zählt nicht. */
  practice?: boolean;
}

const el = (id: string) => document.getElementById(id)!;
const set = (id: string, text: string) => (el(id).textContent = text);
const button = (choice: MenuChoice, parent: string) => el(parent).querySelector<HTMLElement>(`[data-menu='${choice}']`)!;

/** Meldet jeden Menüknopf genau einmal, egal ob mit Maus, Finger oder Tastatur. */
export function onMenu(handler: (choice: MenuChoice) => void): void {
  const menuButton = (e: Event) => (e.target as Element).closest?.<HTMLElement>('[data-menu]');
  // Wer beim Fliegen noch eine Taste hält, während die Tafel erscheint, soll beim Loslassen dort nichts auslösen.
  let began: Element | null | undefined = null;
  document.addEventListener('pointerdown', (e) => (began = menuButton(e)), true);
  document.addEventListener('click', (e) => {
    if (e.detail > 0 && menuButton(e) !== began) return;
    const choice = menuButton(e)?.dataset.menu;
    // Ein Doppeltipp soll nicht auch noch den Knopf treffen, der danach an derselben Stelle erscheint.
    if (choice && e.detail < 2) handler(choice as MenuChoice);
  });
  document.addEventListener('keydown', (e) => {
    if ((e.key !== 'Enter' && e.key !== ' ') || !menuButton(e)) return;
    // Der Browser macht daraus einen Klick. Die Spielsteuerung darf die Taste nicht auch noch sehen.
    e.stopPropagation();
    if (e.repeat) e.preventDefault();
  });
}

const SCREENS = ['title', 'school', 'lesson', 'workshop', 'lesson-end', 'free', 'planes', 'tour', 'tour-stage', 'import', 'report', 'badges', 'levels', 'result', 'race', 'lobby', 'offer'] as const;

/** Zeigt genau einen der Bildschirme, bei null nur das Spiel. */
export function showScreen(name: (typeof SCREENS)[number] | null): void {
  for (const id of SCREENS) el(id).hidden = id !== name;
}

const focus = (target: HTMLElement) => target.focus({ preventScroll: true });

export function fillTitle(info: TitleInfo): void {
  set('fly-info', info.next);
  set('hangar-info', info.plane);
  button('daily', 'title').title = info.dailyDate;
  set('daily-info', `${REGIONS[info.dailyRegion].name} · ${WEATHER[info.dailyWeather].name}`);
  const best = info.dailyBest === null ? 'Heute noch nicht geflogen' : `Heute: ${info.dailyBest} Punkte`;
  set('daily-best', info.streak > 1 ? `${best} · ${info.streak} Tage in Folge` : best);
  set('free-info', `${info.fixedSeed === null ? '' : `Strecke ${info.fixedSeed} · `}Region und Wetter`);
  set('badge-count', `${info.badges} von ${BADGES.length}`);
  set('school-progress', info.lessons === LESSONS.length ? 'Alle Lektionen geschafft' : `${info.lessons} von ${LESSONS.length} Lektionen`);
  set('level-text', LEVELS[info.level].text);
  for (const id of LEVEL_IDS) button(id, 'title').setAttribute('aria-pressed', String(id === info.level));
  set('title-best', info.best ? `Bestleistung: ${info.best} Punkte${info.bestPlane && ` mit ${info.bestPlane}`}` : info.lessons ? '' : 'Neu hier? Fang in der Flugschule an.');
  // Wer noch nie geflogen ist, soll die Flugschule nicht übersehen.
  button('school', 'title').classList.toggle('welcome', !info.best && !info.lessons);
}

export const focusTitle = (choice: 'takeoff' | 'hangar' | 'free' | 'badges' | 'info' | 'school' | 'tour') => focus(button(choice, 'title'));

/** Auswahl für den freien Flug am Kartentisch. `picked` behält den Tastaturfokus. */
export function showFree(wish: Wish, best: number, seen: number, picked: MenuChoice = 'go'): void {
  showScreen('free');
  // Erst sichtbar hat der Tisch Maße.
  fillTable(wish, best, seen, picked.startsWith('custom:') && picked !== 'custom:close');
  // Beim Aufklappen der Wetterstation springt der Fokus auf den ersten Regler, beim Zuklappen zurück auf ihre Karte.
  const target = picked === 'custom:open' ? "#station button[aria-pressed='true']" : `button[data-menu='${picked === 'custom:close' ? 'custom:open' : picked}']`;
  focus(el('free').querySelector<HTMLElement>(target)!);
}

/** `online`: Dann hält das Menü nichts an. */
export const showPause = (on: boolean, online = false) => {
  el('pause').hidden = !on;
  set('pause-title', online ? 'Menü' : 'Pause');
  el('pause-online').hidden = !online;
};

function badgeItem(badge: Badge, earned: boolean): HTMLLIElement {
  const item = document.createElement('li');
  item.className = earned ? 'earned' : 'open';
  const name = document.createElement('b');
  name.textContent = badge.name;
  const text = document.createElement('span');
  text.textContent = badge.text;
  item.append(name, text);
  return item;
}

export function showBadges(earned: ReadonlySet<string>): void {
  set('badges-count', `${BADGES.filter((b) => earned.has(b.id)).length} von ${BADGES.length} verdient`);
  const sorted = [...BADGES].sort((a, b) => Number(earned.has(b.id)) - Number(earned.has(a.id)));
  el('badge-list').replaceChildren(...sorted.map((b) => badgeItem(b, earned.has(b.id))));
  showScreen('badges');
  el('badge-list').scrollTop = 0;
  focus(button('back', 'badges'));
}

export function showLevelInfo(level: Level): void {
  const table = el('level-table') as HTMLTableElement;
  fillLevelInfo(table, level);
  showScreen('levels');
  table.parentElement!.scrollTop = 0;
  focus(button('back', 'levels'));
}

export function showResult(r: RunResult, info: ResultInfo): void {
  set('result-title', TITLES[r.kind]);
  set('result-text', r.kind === 'crash' ? `${CRASHES[r.surface]} Nur die halbe Strecke zählt.` : TEXTS[r.kind]);
  set('result-km', `${km(r.km)} km`);
  set('result-factor', `×${r.multiplier.toLocaleString('de-DE')}`);
  set('result-soft', r.bonus ? `+${r.bonus} für weiches Aufsetzen` : '–');
  set('result-time', `${clockText(r.hour)} Uhr`);
  set('result-alt', `${Math.round(r.maxAlt)} m`);
  set('result-points', String(r.points));
  set('result-route', info.newRouteBest ? 'Neuer bester Flug auf dieser Strecke' : info.routeBest ? `Bester Flug auf dieser Strecke: ${info.routeBest}` : '');
  set('result-level', `${REGIONS[info.region].name} · ${LEVELS[info.level].name}${info.plane && ` · ${info.plane}`}${info.custom ? ' · Eigenes Wetter' : ''}`);
  if (info.rivalKm !== undefined) {
    const ahead = r.km - info.rivalKm;
    set('result-route', `Echter Flug: ${km(info.rivalKm)} km, ${ahead >= 0 ? 'du warst' : 'dir fehlten'} ${km(Math.abs(ahead))} km${ahead >= 0 ? ' weiter' : ''}`);
  }
  set('result-best', info.custom ? 'Eigenes Wetter zählt nicht für Bestwerte.' : info.rivalKm !== undefined ? '' : info.newBest ? 'Neue Bestleistung!' : `Bestleistung: ${info.best}`);
  if (info.practice) {
    set('result-route', '');
    set('result-best', 'Übungsflug: zählt nicht für Bestleistungen');
  }
  el('result-resume').hidden = !info.resume;
  button('share', 'result').hidden = !!info.practice;
  el('result-badges').replaceChildren(...info.badges.map((b) => badgeItem(b, true)));
  el('result-new').hidden = info.badges.length === 0;
  const screen = el('result');
  screen.dataset.kind = r.kind;
  showScreen('result');
  screen.scrollTop = 0;
  focus(button('again', 'result'));
}
