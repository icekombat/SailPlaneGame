/**
 * „Vom letzten Platz weiter“: Nach einer missglückten Landung im freien Flug darf man dort
 * neu beginnen, wo man zuletzt einen Platz überflogen hat. Gewertet wird das nicht.
 */
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';

export interface Checkpoint {
  /** Nummer des zuletzt überflogenen Platzes */
  airfield: number;
  /** Sekunden seit Tagesbeginn, zu denen man dort war */
  time: number;
}

/** So hoch über dem Platz geht es weiter, etwas höher als nach dem Windenstart */
const HEIGHT = 650;

/** Meldet jeden überflogenen Platz. */
export function followFields(game: Game, passed: (at: Checkpoint) => void): void {
  game.events.on('airfieldPassed', ({ count }) => passed({ airfield: count, time: game.state.time }));
}

/** Setzt ein frisches Spiel derselben Strecke an den Platz. */
export function resume(game: Game, at: Checkpoint): void {
  const field = game.world.airfield(at.airfield);
  const x = field.x + TUNING.world.airfieldHalfLength + 1;
  // Schon mitgezählt, sonst käme die Meldung zum Überflug gleich noch einmal.
  game.state.airfieldsPassed = at.airfield;
  game.startInAir(x, game.world.heightAt(x) + HEIGHT, at.time);
}
