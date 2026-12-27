/*
 * Eigenes Wetter im freien Flug: fünf Regler mit je drei Stufen. Hier stehen die Einstellungen,
 * das Prüfen gespeicherter Werte und das Umrechnen auf Region und Wetter.
 * Die vier Wetterkarten sind bestimmte Stellungen dieser Regler und ergeben genau ihre Werte.
 */
import type { Region } from '../config/regions';
import { WEATHER, type WeatherKind } from './weather';

/** 0 = wenig, 1 = normal, 2 = viel. Bei den Schauern ist 0 „keine“ und damit das Übliche. */
export type Step = 0 | 1 | 2;

export const SLIDERS = [
  { key: 'lift', name: 'Aufwind', hint: 'So schnell steigst du beim Kreisen', steps: ['schwach', 'normal', 'kräftig'] },
  { key: 'base', name: 'Wolkenhöhe', hint: 'So hoch kannst du steigen', steps: ['tief', 'normal', 'hoch'] },
  { key: 'wind', name: 'Wind', hint: 'Mehr Wind: Hänge tragen besser, Thermik wird schwächer', steps: ['schwach', 'normal', 'stark'] },
  { key: 'gap', name: 'Abstand der Aufwinde', hint: 'So weit ist es von einem zum nächsten', steps: ['dicht', 'normal', 'weit'] },
  { key: 'rain', name: 'Schauer', hint: 'Davor steigt es, im Regen geht es abwärts', steps: ['keine', 'vereinzelt', 'viele'] },
] as const;

export type SliderKey = (typeof SLIDERS)[number]['key'];

/** `clouds` ist kein Regler: ohne Wolken (Blauthermik) gibt es nur über die Wetterkarte. */
export type Custom = Record<SliderKey, Step> & { clouds: boolean };

const NORMAL: Custom = { lift: 1, base: 1, wind: 1, gap: 1, rain: 0, clouds: true };

const PRESETS: Record<WeatherKind, Custom> = {
  cumulus: NORMAL,
  blue: { ...NORMAL, clouds: false },
  windy: { ...NORMAL, wind: 2 },
  showers: { ...NORMAL, rain: 1 },
};

/** Die Reglerstellung zu einer Wetterkarte, bei „Zufall“ alles normal */
export const presetOf = (weather: WeatherKind | null): Custom => ({ ...PRESETS[weather ?? 'cumulus'] });

const same = (a: Custom, b: Custom) => a.clouds === b.clouds && SLIDERS.every(({ key }) => a[key] === b[key]);

/** Die Wetterkarte, die genau so eingestellt ist, sonst null: dann ist es eigenes Wetter. */
export const cardOf = (custom: Custom): WeatherKind | null =>
  (Object.keys(PRESETS) as WeatherKind[]).find((kind) => same(PRESETS[kind], custom)) ?? null;

/** Verstellt einen Regler. Aus Schauern fällt Regen, dafür braucht es Wolken. */
export function turn(custom: Custom, key: SliderKey, step: Step): Custom {
  const next = { ...custom, [key]: step };
  return { ...next, clouds: next.clouds || next.rain > 0 };
}

export const isSlider = (name: unknown): name is SliderKey => SLIDERS.some(({ key }) => key === name);
export const isStep = (value: unknown): value is Step => value === 0 || value === 1 || value === 2;

/** Prüft, was aus dem Speicher kommt. Alles Unpassende ergibt null. */
export function readCustom(stored: unknown): Custom | null {
  if (typeof stored !== 'object' || stored === null) return null;
  const v = stored as Record<string, unknown>;
  if (typeof v.clouds !== 'boolean' || !SLIDERS.every(({ key }) => isStep(v[key]))) return null;
  return turn({ ...(Object.fromEntries(SLIDERS.map(({ key }) => [key, v[key]])) as Custom), clouds: v.clouds }, 'rain', v.rain as Step);
}

/** Kurzform für die Adresse, etwa 211101 */
export const encodeCustom = (custom: Custom) => SLIDERS.map(({ key }) => custom[key]).join('') + (custom.clouds ? '1' : '0');

export function decodeCustom(code: string | null): Custom | null {
  if (!code || !/^[0-2]{5}[01]$/.test(code)) return null;
  return readCustom({ ...Object.fromEntries(SLIDERS.map(({ key }, i) => [key, Number(code[i])])), clouds: code[5] === '1' });
}

/** Die Wetterlage, die dem eigenen Wetter am nächsten kommt. Sie bestimmt Bilder wie den Himmel am Platz. */
export const kindOf = ({ clouds, rain, wind }: Custom): WeatherKind => (!clouds ? 'blue' : rain ? 'showers' : wind === 2 ? 'windy' : 'cumulus');

const LIFT = [0.72, 1, 1.35] as const;
const BASE = [0.74, 1, 1.3] as const;
/** Bei schwachem Wind stehen die Bärte ruhig, die Hänge tragen aber kaum. Starker zerzaust sie, dafür tragen Hänge und hinter hohen Bergen stehen Wellen. */
const WIND = [{ wind: 0.4, thermals: 1.06 }, { wind: 1, thermals: 1 }, { wind: WEATHER.windy.wind, thermals: WEATHER.windy.thermals }] as const;
/** Faktor auf den Abstand der Bärte und auf den Anteil der Lücken der Region */
const GAP = [{ spacing: 0.7, gaps: 0.4 }, { spacing: 1, gaps: 1 }, { spacing: 1.35, gaps: 1 }] as const;

/** Was die Luft an diesem Tag ausmacht, egal ob Wetterkarte oder eigenes Wetter */
export interface Sky {
  custom: boolean;
  name: string;
  tip: string;
  thermals: number;
  wind: number;
  /** Abstand der Bärte, 1 = wie immer */
  spacing: number;
  clouds: boolean;
  /** Leewellen hinter hohen Bergen */
  waves: boolean;
  /** 0 = keine, 1 = vereinzelt, 2 = viele */
  showers: Step;
}

/** Der wichtigste Rat zu dieser Einstellung */
function tipOf(c: Custom): string {
  if (c.rain === 2) return 'Viele Schauer: Davor steigt es, darin geht es steil abwärts';
  if (c.lift === 0) return 'Schwache Aufwinde: Nimm jeden mit und flieg sparsam';
  if (c.gap === 2) return 'Weite Wege zwischen den Aufwinden: Steig hoch, bevor du weiterfliegst';
  if (c.base === 0) return 'Tiefe Wolken: Viel Höhe gibt es heute nicht, plane früh';
  if (c.rain === 1) return WEATHER.showers.tip;
  if (c.wind === 2) return WEATHER.windy.tip;
  if (!c.clouds) return WEATHER.blue.tip;
  return WEATHER.cumulus.tip;
}

export function skyOf(weather: WeatherKind, custom: Custom | null): Sky {
  const c = custom ?? presetOf(weather);
  const card = custom ? cardOf(c) : weather;
  return {
    custom: card === null,
    name: card ? WEATHER[card].name : 'Eigenes Wetter',
    tip: card ? WEATHER[card].tip : tipOf(c),
    thermals: LIFT[c.lift] * WIND[c.wind].thermals * (c.rain ? WEATHER.showers.thermals : 1) * (c.clouds ? 1 : WEATHER.blue.thermals),
    wind: WIND[c.wind].wind * (c.clouds ? 1 : WEATHER.blue.wind),
    spacing: GAP[c.gap].spacing,
    clouds: c.clouds,
    waves: c.wind === 2,
    showers: c.rain,
  };
}

/** Die Region unter diesem Wetter: andere Wolkenhöhe und andere Lücken zwischen den Bärten. */
export function regionUnder(region: Region, custom: Custom | null): Region {
  if (!custom) return region;
  return { ...region, base: region.base * BASE[custom.base], gaps: region.gaps * GAP[custom.gap].gaps };
}

/** Was am Kartentisch gewählt ist: eine Wetterkarte, der Zufall (null) oder eigenes Wetter. */
export interface Choice {
  weather: WeatherKind | null;
  custom: Custom | null;
}

/**
 * Ein Handgriff an der Wetterstation: `reset`, `dice` oder `set:<Regler>:<Stufe>`. Alles andere ändert nichts.
 * Steht danach alles wie auf einer Karte, gilt wieder die Karte.
 */
export function adjust({ weather, custom }: Choice, command: string, random: () => number): Choice {
  const now = custom ?? presetOf(weather);
  const [what, key, step] = command.split(':');
  let next: Custom;
  if (what === 'reset') next = presetOf('cumulus');
  else if (what === 'dice') {
    const roll = () => Math.floor(random() * 3) as Step;
    next = turn({ lift: roll(), base: roll(), wind: roll(), gap: roll(), rain: 0, clouds: now.clouds }, 'rain', roll());
  } else if (what === 'set' && isSlider(key) && isStep(Number(step))) next = turn(now, key, Number(step) as Step);
  else return { weather, custom };
  const card = cardOf(next);
  return card ? { weather: card, custom: null } : { weather, custom: next };
}
