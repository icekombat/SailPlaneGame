import { WEATHER, type WeatherKind } from '../air/weather';
import { encodeCustom, type Custom } from '../air/custom';
import { LEVELS, type Level } from '../config/levels';
import { REGIONS, type RegionId } from '../config/regions';
import type { RunResult } from '../core/state';
import { km } from './format';

export interface ShareInfo {
  region: RegionId;
  weather: WeatherKind;
  /** Eigenes Wetter von der Wetterstation */
  custom?: Custom | null;
  level: Level;
  seed: number;
  /** Kalendertag wie 2026-05-31 bei einer Tagesstrecke, sonst null */
  day: string | null;
  result: RunResult;
  /** Name des Flugzeugs, falls es eine Auswahl gab */
  plane?: string;
}

export const LANDINGS = { airfield: 'am Platz gelandet', outlanding: 'Außenlandung', crash: 'Bruchlandung' } as const;

/** Tag mit Jahr, damit der Text auch später noch stimmt. */
export function fullDate(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Damit fliegen andere genau dieselbe Strecke. */
export const replayQuery = ({ seed, weather, region, custom }: ShareInfo) =>
  `?seed=${seed}&weather=${weather}&region=${region}${custom ? `&custom=${encodeCustom(custom)}` : ''}`;

export const routeName = (info: ShareInfo) => (info.day ? `Tagesstrecke vom ${fullDate(info.day)}` : 'Freier Flug');
export const conditions = (info: ShareInfo) =>
  [REGIONS[info.region].name, info.custom ? 'Eigenes Wetter' : WEATHER[info.weather].name, LEVELS[info.level].name, info.plane].filter(Boolean).join(' · ');

/** Private Adressen nützen niemandem sonst. */
const LOCAL = /^(localhost|.*\.(localhost|local|lan|test)|127\..*|0\.0\.0\.0|10\..*|192\.168\..*|169\.254\..*|172\.(1[6-9]|2\d|3[01])\..*|\[.*\])$/;

/** Adresse zum Mitfliegen, oder null, wenn das Spiel nur auf diesem Rechner läuft. */
export function shareLink(place: Pick<Location, 'protocol' | 'hostname' | 'origin' | 'pathname'>, info: ShareInfo): string | null {
  if (!/^https?:$/.test(place.protocol) || !place.hostname.includes('.') || LOCAL.test(place.hostname)) return null;
  // Ein Link auf die Startseite würde bereits morgen eine andere Tagesstrecke anbieten.
  return place.origin + place.pathname + replayQuery(info);
}

export function shareText(info: ShareInfo, link: string | null): string {
  const { result } = info;
  const lines = [
    `Endanflug: ${km(result.km)} km, ${result.points} Punkte, ${LANDINGS[result.kind]}`,
    `${routeName(info)} · ${conditions(info)}`,
  ];
  if (info.day) lines.push(`Zum Nachfliegen im freien Flug mit dem Vereinsflugzeug: ${link ?? replayQuery(info)}`);
  else lines.push(link ?? `Zum Nachfliegen: ${replayQuery(info)}`);
  return lines.join('\n');
}
