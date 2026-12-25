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
 * Alle Stufen fliegen in derselben Luft, nur die Hilfen fallen weg.
 * So bleiben Strecken vergleichbar, und die Balance gilt für alle.
 */
export const LEVELS = {
  easy: {
    name: 'Flugschüler',
    text: 'Alle Hilfen: Aufwinde sind sichtbar, Hinweise begleiten dich.',
    aids: { air: true, trail: true, hints: true, ring: true, needle: true, arrival: true, verdict: true },
  },
  pilot: {
    name: 'Pilot',
    text: 'Aufwinde sind unsichtbar, keine Hinweise. Achte auf Wolken und Bussarde.',
    aids: { air: false, trail: false, hints: false, ring: true, needle: true, arrival: true, verdict: true },
  },
  pro: {
    name: 'Nach Gehör',
    text: 'Auch ohne Varionadel, Kreispunkte und Endanflugrechner. Ton an!',
    aids: { air: false, trail: false, hints: false, ring: false, needle: false, arrival: false, verdict: false },
  },
} as const satisfies Record<string, { name: string; text: string; aids: Aids }>;

export type Level = keyof typeof LEVELS;
export const LEVEL_IDS = Object.keys(LEVELS) as Level[];
export const isLevel = (v: unknown): v is Level => typeof v === 'string' && Object.hasOwn(LEVELS, v);
