import type { Game } from '../core/game';

/** Aufgezeichneter Flug. Der Inhalt ist Sache dieses Moduls, `points` ist die erreichte Wertung. */
export interface GhostTrack {
  points: number;
  data: number[];
}

export interface GhostPose {
  x: number;
  alt: number;
  heading: number;
  pitch: number;
  bank: number;
}

/** Schreibt einen Flug mit. Nach jedem Simulationsschritt `record()` aufrufen. */
export class GhostRecorder {
  constructor(_game: Game) {}
  record(): void {}
  finish(points: number): GhostTrack {
    return { points, data: [] };
  }
}

/** Wo der Geist zur Spielzeit `time` ist, null nach seinem Flugende. */
export function sampleGhost(_track: GhostTrack, _time: number): GhostPose | null {
  return null;
}

/** `route` benennt Strecke und Wetter eindeutig. */
export function loadGhost(_route: string): GhostTrack | null {
  return null;
}

/** Speichert nur, wenn der Flug besser war. Liefert true bei neuer Bestleistung. */
export function saveGhost(_route: string, _track: GhostTrack): boolean {
  return false;
}
