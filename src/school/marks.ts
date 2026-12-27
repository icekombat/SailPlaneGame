/** Zeichen, die eine Übung in die Landschaft setzt. Gezeichnet werden sie in render/marks.ts. */
export type Mark =
  /** Ring zum Hindurchfliegen */
  | { kind: 'ring'; x: number; alt: number; radius: number; state: 'next' | 'later' | 'hit' | 'missed' }
  /** Sichtbar gemachte steigende Luft, nur für die ersten Lektionen. `lift` 0..1 */
  | { kind: 'column'; x: number; half: number; from: number; to: number; lift: number }
  /** Pfeil mit kurzem Text, zeigt von oben auf eine Stelle */
  | { kind: 'arrow'; x: number; alt: number; text: string };
