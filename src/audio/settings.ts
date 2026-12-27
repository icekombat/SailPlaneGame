import { load, save } from '../meta/storage';
import { isStyle, type StyleId } from './styles';

/** Was im Radio läuft: ein Stil, eigene Dateien oder nichts */
export type MusicChoice = StyleId | 'own' | 'off';

export interface AudioSettings {
  choice: MusicChoice;
  /** Reglerstellungen 0..1 */
  music: number;
  effects: number;
  shuffle: boolean;
}

export const DEFAULTS: AudioSettings = { choice: 'calm', music: 1, effects: 1, shuffle: false };

/** So weit lässt sich das Vario höchstens leiser stellen. Ganz still macht es nur „Ton aus“. */
export const VARIO_FLOOR = 0.5;

/** Gehört wird ungefähr logarithmisch, darum der Regler quadratisch. */
export const sliderGain = (position: number) => position * position;
export const varioGain = (effects: number) => Math.max(VARIO_FLOOR, sliderGain(effects));

const KEY = 'sailplane.audio';
const level = (v: unknown, fallback: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : fallback);

export function loadAudio(): AudioSettings {
  const raw = (load(KEY) ?? {}) as Partial<Record<keyof AudioSettings, unknown>>;
  const choice = typeof raw.choice === 'string' && (isStyle(raw.choice) || raw.choice === 'own' || raw.choice === 'off') ? (raw.choice as MusicChoice) : DEFAULTS.choice;
  return { choice, music: level(raw.music, DEFAULTS.music), effects: level(raw.effects, DEFAULTS.effects), shuffle: raw.shuffle === true };
}

export const saveAudio = (settings: AudioSettings): void => void save(KEY, settings);
