import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import type { Controls } from '../core/state';
import { distanceKm } from '../scoring/scoring';
import { createPilot, SKILLED, type BotOptions } from './pilot';

export interface Rival {
  name: string;
  /** Wie er fliegt, für die Tafel */
  style: string;
  color: readonly [number, number, number];
  opts: BotOptions;
  /** So viele Schritte braucht er vom Entschluss bis zur Hand am Knüppel. */
  delay: number;
}

/**
 * Ein starker, ein mittlerer und ein gemütlicher Gegner. Am meisten macht die Reaktionszeit aus:
 * Wer beim Zentrieren zu spät kommt, trifft den Kern nicht. Gemessen auf je 30 Strecken und allen Stufen.
 */
export const RIVALS: readonly Rival[] = [
  { name: 'Kim', style: 'nimmt jeden Bart mit', color: [96, 190, 255], opts: { ...SKILLED, minLift: 35, widens: true, chooses: true, flaps: true }, delay: 18 },
  { name: 'Robin', style: 'hat es eilig', color: [255, 98, 120], opts: { ...SKILLED, minLift: 70, widens: true, chooses: true, flaps: true }, delay: 10 },
  { name: 'Toni', style: 'fliegt gemütlich', color: [150, 220, 90], opts: { ...SKILLED, flaps: true }, delay: 30 },
];

export interface Racer {
  name: string;
  style: string;
  color: readonly [number, number, number];
  game: Game;
  /** Bringt einen anderen auf den Stand der gemeinsamen Zeit. Fehlt es, fliegt hier der Spieler. */
  advance: ((time: number, dt?: number) => void) | null;
  /** 0..1, blasser wird, von wem nichts mehr kommt */
  presence?: () => number;
}

/** Unten ist, wer aufgesetzt hat. Seine Wertung steht dann fest, auch wenn er noch ausrollt. */
export const landed = (r: Racer) => r.game.state.result !== null || stopped(r);
const stopped = (r: Racer) => r.game.state.phase === 'finished';
/** Wer fertig ist, zeigt seine Wertung, wer noch fliegt, seine Strecke. */
export const kmOf = (r: Racer) => r.game.state.result?.km ?? distanceKm(r.game.state.glider.x);

/** Führt die Entschlüsse eines Testpiloten erst nach seiner Reaktionszeit aus. */
function late(pilot: () => Controls, delay: number): () => Controls {
  const waiting: Controls[] = [];
  return () => {
    waiting.push(pilot());
    return waiting.length > delay ? waiting.shift()! : { stick: 0, brakes: false, action: false, exit: false };
  };
}

/** Länger dauert kein Flug. Schützt davor, dass „Ergebnis sofort“ nie fertig wird. */
const LONGEST = 600;

/**
 * Mehrere fliegen zur selben Zeit dieselbe Strecke, jeder in seinem eigenen Spiel.
 * Sie stören einander nicht, sehen sich aber.
 */
export class Race {
  /** Sekunden seit dem gemeinsamen Start. Läuft weiter, wenn man selbst schon unten ist. */
  time = 0;

  /** Der erste ist der Spieler. `online`: Echte Mitspieler kann niemand vorspulen oder anhalten. */
  constructor(readonly racers: readonly Racer[], readonly online = false) {}

  start(): void {
    for (const r of this.racers) r.game.start();
  }

  /** Ein Schritt für alle. `controls` gelten nur für den Spieler. */
  step(controls: Controls, dt: number = TUNING.step): void {
    this.time += dt;
    for (const r of this.racers) if (!stopped(r)) r.advance ? r.advance(this.time, dt) : r.game.step(controls, dt);
  }

  get over(): boolean {
    return this.racers.every(landed);
  }

  /** Die noch fliegen, der Weiteste zuerst */
  get airborne(): Racer[] {
    return this.racers.filter((r) => r.advance && !landed(r)).sort((a, b) => kmOf(b) - kmOf(a));
  }

  /** Rechnet die übrigen Flüge zu Ende. Der eigene muss schon vorbei sein. */
  finish(): void {
    if (this.online) return;
    for (const r of this.racers) while (r.advance && !stopped(r)) {
      if (r.game.state.time > LONGEST) r.game.halt();
      else r.advance(r.game.state.time, TUNING.step);
    }
  }

  /** Gelandete nach Punkten, dahinter alle, die noch fliegen. Endgültig ist die Reihe erst mit `over`. */
  get standing(): Racer[] {
    const points = (r: Racer) => r.game.state.result?.points ?? -1;
    return [...this.racers].sort((a, b) => points(b) - points(a) || kmOf(b) - kmOf(a));
  }

  /** Bei gleichen Punkten derselbe Platz */
  place(r: Racer): number {
    const points = (one: Racer) => one.game.state.result?.points ?? 0;
    return 1 + this.racers.filter((other) => points(other) > points(r)).length;
  }
}

/** Rennen gegen Testpiloten. `create` baut für jeden Gegner dieselbe Strecke noch einmal. */
export const raceAgainstPilots = (mine: Game, create: () => Game, rivals: readonly Rival[] = RIVALS): Race =>
  new Race([
    { name: 'Du', style: '', color: [255, 160, 80], game: mine, advance: null },
    ...rivals.map(({ name, style, color, opts, delay }) => {
      const game = create();
      const pilot = late(createPilot(game, opts), delay);
      return { name, style, color, game, advance: (_: number, dt?: number) => game.step(pilot(), dt) };
    }),
  ]);
