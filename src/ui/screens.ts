import { WEATHER, type WeatherKind } from '../air/weather';
import type { RunResult } from '../core/state';
import { clockText, km } from './format';

const BEST_KEY = 'sailplane.best';

const TITLES = { airfield: 'Am Platz gelandet', outlanding: 'Außenlandung', crash: 'Bruchlandung' } as const;
const TEXTS = {
  airfield: 'Sauber heimgebracht. Der Bonus gehört dir.',
  outlanding: 'Heil auf dem Acker. Die Strecke zählt, der Bonus ist weg.',
  crash: 'Das hat gekracht. Nur die halbe Strecke zählt.',
} as const;

export const loadBest = (): number => {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
};

const show = (id: string, on: boolean) => {
  document.getElementById(id)!.hidden = !on;
};

export function showTitle(on: boolean, weather: WeatherKind): void {
  show('title', on);
  const { name, tip } = WEATHER[weather];
  document.getElementById('title-weather')!.textContent = `${name}: ${tip}`;
  const best = loadBest();
  document.getElementById('title-best')!.textContent = best ? `Bestleistung: ${best} Punkte` : '';
}

export const showPause = (on: boolean) => show('pause', on);

export function hideResult(): void {
  show('result', false);
}

export function showResult(r: RunResult): void {
  const best = loadBest();
  const record = r.points > best;
  if (record) {
    try {
      localStorage.setItem(BEST_KEY, String(r.points));
    } catch {
      // Ohne Speicher gibt es eben keine Bestleistung.
    }
  }
  const set = (id: string, text: string) => (document.getElementById(id)!.textContent = text);
  set('result-title', TITLES[r.kind]);
  set('result-text', TEXTS[r.kind]);
  set('result-km', `${km(r.km)} km`);
  set('result-factor', `×${r.multiplier.toLocaleString('de-DE')}`);
  set('result-soft', r.bonus ? `+${r.bonus} für weiches Aufsetzen` : '–');
  set('result-time', `${clockText(r.hour)} Uhr`);
  set('result-alt', `${Math.round(r.maxAlt)} m`);
  set('result-points', String(r.points));
  set('result-best', record ? 'Neue Bestleistung!' : `Bestleistung: ${best}`);
  document.getElementById('result')!.dataset.kind = r.kind;
  show('result', true);
}
