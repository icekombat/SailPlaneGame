import { CALM, type Rules } from './rules';

/** Was dem Spieler außer Landschaft, Wolken, Bussarden und Ton noch hilft. */
export interface Aids {
  /** Flimmern in der Thermik und Windstreifen am Hang */
  air: boolean;
  /** Flugspur nach Steigen und Sinken gefärbt */
  trail: boolean;
  /** Hinweise am unteren Rand */
  hints: boolean;
  /** Punkte am Kreis, die zeigen, wo es am besten stieg */
  ring: boolean;
  /** Varionadel, sonst zählt nur der Ton */
  needle: boolean;
  /** Ankunftshöhe und Landefenster am nächsten Platz */
  arrival: boolean;
  /** Text, wie gut das Zentrieren war */
  verdict: boolean;
}

/**
 * Strecke, Wolken und Wetter sind in jeder Stufe gleich. Nach oben fallen Hilfen weg,
 * und die Luft wird anspruchsvoller.
 */
export const LEVELS = {
  easy: {
    name: 'Flugschüler',
    text: 'Alle Hilfen: Aufwinde sind sichtbar, Hinweise begleiten dich.',
    aids: { air: true, trail: true, hints: true, ring: true, needle: true, arrival: true, verdict: true },
    rules: CALM,
  },
  pilot: {
    name: 'Pilot',
    text: 'Aufwinde sind unsichtbar. Zu langsam reißt die Strömung ab, manchmal verschwindet die Sonne.',
    aids: { air: false, trail: false, hints: false, ring: true, needle: true, arrival: true, verdict: true },
    rules: { ...CALM, stall: true, veil: true, lanes: true, widths: true },
  },
  pro: {
    name: 'Nach Gehör',
    text: 'Nur der Ton hilft, und er hinkt nach. Enge Bärte wandern mit dem Wind. Ton an!',
    aids: { air: false, trail: false, hints: false, ring: false, needle: false, arrival: false, verdict: false },
    rules: { drift: true, lag: true, torn: true, stall: true, veil: true, lanes: true, widths: true, turns: true, flaps: true },
  },
} as const satisfies Record<string, { name: string; text: string; aids: Aids; rules: Rules }>;

export type Level = keyof typeof LEVELS;
export const LEVEL_IDS = Object.keys(LEVELS) as Level[];
export const isLevel = (v: unknown): v is Level => typeof v === 'string' && Object.hasOwn(LEVELS, v);
