import type { WeatherKind } from '../air/weather';
import type { Performance } from '../flight/polar';
import type { Surface } from '../world/world';

export type Phase = 'ready' | 'launch' | 'flying' | 'circling' | 'rollout' | 'finished';

/** Was der Spieler gerade will. `action`, `exit` und `dump` gelten nur für einen Schritt. */
export interface Controls {
  /** -1 = Nase runter, 1 = Nase hoch */
  stick: number;
  brakes: boolean;
  action: boolean;
  exit: boolean;
  /** Wasserventile öffnen oder schließen */
  dump?: boolean;
  /** Zur Seite: geradeaus in die andere Wolkenreihe wechseln */
  side?: boolean;
  /** Kreis enger (-1) oder weiter (1) stellen */
  nudge?: -1 | 1;
  /** Wölbklappe eine Stellung weiter */
  flap?: boolean;
}

export const NO_CONTROLS: Controls = { stick: 0, brakes: false, action: false, exit: false };

export interface Glider {
  x: number;
  alt: number;
  speed: number;
  /** Bahnwinkel in Bogenmaß, positiv = steigen */
  pitch: number;
  /** 0 = nach rechts, wächst beim Kreisen */
  heading: number;
  bank: number;
  /** Klappenstellung 0..1 */
  brakes: number;
  /** Steigen der umgebenden Luft */
  lift: number;
  /** Energiekompensiertes Steigen, wie es wirklich ist */
  vario: number;
  /** Was das Variometer anzeigt und hören lässt */
  reading: number;
  /** Sekunden, die schon zu langsam geflogen wird */
  slow: number;
  /** Restliche Sekunden eines Strömungsabrisses */
  stall: number;
  /** Flugleistung des gewählten Musters, ohne Angabe das Vereinsflugzeug */
  plane?: Performance;
  /** Liter Wasserballast an Bord */
  water?: number;
  /** Ventile offen */
  dumping?: boolean;
  /** In welcher Wolkenreihe: 0 vorn, 1 hinten, dazwischen beim Wechsel */
  lane?: number;
  laneTarget?: number;
  /** Stellung der Wölbklappe und was sie gerade am Sinken ändert, siehe flight/flaps.ts */
  flap?: -1 | 0 | 1;
  flapDrag?: number;
}

export interface Circle {
  /** Kreismittelpunkt, z zeigt in die Tiefe */
  cx: number;
  cz: number;
  targetX: number;
  targetZ: number;
  angle: number;
  cooldown: number;
  time: number;
  /** Zuletzt gemessenes Steigen je Kreisrichtung */
  samples: Array<number | null>;
  /** Eng (-1), normal oder weit (1) */
  width?: -1 | 0 | 1;
  /** Was gerade wirklich geflogen wird, gleitet weich zur gewählten Weite */
  radius?: number;
  period?: number;
  sinkFactor?: number;
  /** 1: linksherum, -1: rechtsherum. `turn` läuft beim Umdrehen weich hinterher. */
  side?: 1 | -1;
  turn?: number;
}

export type LandingKind = 'airfield' | 'outlanding' | 'crash';

export interface RunResult {
  kind: LandingKind;
  surface: Surface;
  soft: boolean;
  km: number;
  multiplier: number;
  bonus: number;
  points: number;
  hour: number;
  airfields: number;
  maxAlt: number;
}

export interface GameState {
  seed: number;
  weather: WeatherKind;
  phase: Phase;
  /** Sekunden seit dem Start */
  time: number;
  hour: number;
  phaseTime: number;
  glider: Glider;
  launchAngle: number;
  circle: Circle | null;
  airfieldsPassed: number;
  maxAlt: number;
  result: RunResult | null;
}
