export const db = (level: number) => 10 ** (level / 20);

/**
 * Pegel je Schicht in dBFS: Töne als Spitze je Stimme, Rauschen (R) als Effektivwert.
 * Vario -16 · Sinkton -27 · Signale -21 · Musik: Flächen -31, Zupftöne -26 · Bodenschlag -11
 * R: Fahrtwind -41 bei bestem Gleiten bis -30, Zischen -49 bis -32, Klappen -32, Regen -33, Rollen -28
 * Winde -24 · Vögel und Grillen -35. Alles zugleich bleibt unter 0 dBFS, noch vor dem Begrenzer.
 */
export const LEVEL = {
  master: -1,
  vario: -16,
  sink: -27,
  signal: -21,
  thud: -11,
  pad: -31,
  pluck: -26,
  wind: -41.5,
  hiss: -49,
  brakes: -32,
  rain: -33,
  roll: -28,
  winch: -24,
  nature: -35,
} as const;

export const LIMITER = { threshold: -8, ratio: 10, attack: 0.003, release: 0.15 } as const;
/** Browser heben hinter dem Kompressor von selbst an (Web-Audio-Norm). Das nehmen wir wieder zurück. */
export const LIMITER_MAKEUP = -0.6 * LIMITER.threshold * (1 - 1 / LIMITER.ratio);

/** Q der Hoch- und Tiefpässe in dB, wie Web Audio es dort erwartet: maximal glatter Verlauf. */
export const FLAT_Q = -3.01;

/** Effektivwert von weißem Rauschen (Spitze 1) hinter einem Filter. */
export function noiseRms(type: 'bandpass' | 'lowpass' | 'highpass', freq: number, sampleRate: number, q = 1): number {
  const flat = (Math.PI / (2 * Math.SQRT2)) * freq;
  const width = type === 'bandpass' ? ((Math.PI / 2) * freq) / q : type === 'lowpass' ? flat : sampleRate / 2 - flat;
  return Math.sqrt(Math.min(1, width / (sampleRate / 2)) / 3);
}
