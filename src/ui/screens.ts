import { WEATHER, type WeatherKind } from '../air/weather';
import { LEVEL_IDS, LEVELS, type Level } from '../config/levels';
import type { RunResult } from '../core/state';
import { BADGES, type Badge } from '../meta/badges';
import type { Surface } from '../world/world';
import { clockText, km } from './format';
import { fillLevelInfo } from './level-info';

const TITLES = { airfield: 'Am Platz gelandet', outlanding: 'Außenlandung', crash: 'Bruchlandung' } as const;
const TEXTS = {
  airfield: 'Sauber heimgebracht. Der Bonus gehört dir.',
  outlanding: 'Heil auf dem Acker. Die Strecke zählt, der Bonus ist weg.',
} as const;
const CRASHES: Record<Surface, string> = {
  heath: 'In der Heide liegen Findlinge, da kann man nicht landen.',
  forest: 'Im Wald kann man nicht landen.',
  village: 'Zwischen Häusern kann man nicht landen.',
  ridge: 'Am Hang kann man nicht landen.',
  field: 'Zu hart aufgesetzt: Kurz vor dem Boden abfangen.',
  airfield: 'Zu hart aufgesetzt: Kurz vor dem Boden abfangen.',
};

export type MenuChoice = 'daily' | 'free' | 'badges' | 'info' | 'back' | 'again' | 'new' | 'title' | Level;

export interface TitleInfo {
  /** Welche Wahl die Leertaste startet */
  primary: 'daily' | 'free';
  dailyDate: string;
  dailyWeather: WeatherKind;
  /** null = heute noch nicht geflogen */
  dailyBest: number | null;
  streak: number;
  freeRoute: string;
  freeWeather: WeatherKind;
  best: number;
  badges: number;
  level: Level;
}

export interface ResultInfo {
  level: Level;
  newBest: boolean;
  best: number;
  newRouteBest: boolean;
  /** 0 = auf dieser Strecke gibt es noch keine Wertung */
  routeBest: number;
  badges: Badge[];
}

const el = (id: string) => document.getElementById(id)!;
const set = (id: string, text: string) => (el(id).textContent = text);
const button = (choice: MenuChoice, parent: string) => el(parent).querySelector<HTMLElement>(`[data-menu='${choice}']`)!;

/** Meldet jeden Menüknopf genau einmal, egal ob mit Maus, Finger oder Tastatur. */
export function onMenu(handler: (choice: MenuChoice) => void): void {
  const menuButton = (e: Event) => (e.target as Element).closest?.<HTMLElement>('[data-menu]');
  document.addEventListener('click', (e) => {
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

const SCREENS = ['title', 'badges', 'levels', 'result'] as const;

/** Zeigt genau einen der Bildschirme, bei null nur das Spiel. */
export function showScreen(name: (typeof SCREENS)[number] | null): void {
  for (const id of SCREENS) el(id).hidden = id !== name;
}

const focus = (target: HTMLElement) => target.focus({ preventScroll: true });

export function fillTitle(info: TitleInfo): void {
  set('daily-info', `${info.dailyDate} · ${WEATHER[info.dailyWeather].name}`);
  const best = info.dailyBest === null ? 'Heute noch nicht geflogen' : `Heute: ${info.dailyBest} Punkte`;
  set('daily-best', info.streak > 1 ? `${best} · ${info.streak} Tage in Folge` : best);
  set('free-info', `${info.freeRoute} · ${WEATHER[info.freeWeather].name}`);
  set('badge-count', `${info.badges} von ${BADGES.length}`);
  set('level-text', LEVELS[info.level].text);
  for (const id of LEVEL_IDS) button(id, 'title').setAttribute('aria-pressed', String(id === info.level));
  set('title-best', info.best ? `Bestleistung: ${info.best} Punkte` : '');
  for (const choice of ['daily', 'free'] as const) button(choice, 'title').classList.toggle('second', choice !== info.primary);
}

export const focusTitle = (choice: 'daily' | 'free' | 'badges' | 'info') => focus(button(choice, 'title'));

export const showPause = (on: boolean) => {
  el('pause').hidden = !on;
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
  set('result-level', `Stufe: ${LEVELS[info.level].name}`);
  set('result-best', info.newBest ? 'Neue Bestleistung!' : `Bestleistung: ${info.best}`);
  el('result-badges').replaceChildren(...info.badges.map((b) => badgeItem(b, true)));
  el('result-new').hidden = info.badges.length === 0;
  const screen = el('result');
  screen.dataset.kind = r.kind;
  showScreen('result');
  screen.scrollTop = 0;
  focus(button('again', 'result'));
}
