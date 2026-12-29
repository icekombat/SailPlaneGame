import type { Game } from '../core/game';
import { NO_CONTROLS, type Controls } from '../core/state';

/** Alles, was man im Flug drücken kann. In Texten steht dafür `{down}`, die Oberfläche setzt Taste oder Knopf ein. */
export type Key = 'up' | 'down' | 'action' | 'exit' | 'brakes' | 'dump' | 'side' | 'flap';
export const KEYS: readonly Key[] = ['up', 'down', 'action', 'exit', 'brakes', 'dump', 'side', 'flap'];

/** Worauf der Fluglehrer zeigt */
export type Spot = 'alt' | 'speed' | 'vario' | 'goal' | 'field' | 'water' | 'live' | 'lanes' | 'flaps';

/**
 * Ein Schritt der geführten Übung. Der Fluglehrer sagt etwas, und je nach `wait` hält das Spiel dabei an:
 * - `ok`: bis man „Verstanden“ drückt
 * - `key`: bis man `key` drückt, der Druck wirkt dann auch gleich im Flug
 * - `answer`: bis man die richtige der `options` wählt
 * Danach läuft das Spiel, bis `until` erfüllt ist, und der nächste Schritt beginnt.
 */
export interface Step {
  /** Höchstens zwei kurze Sätze */
  say: string;
  key?: Key;
  spot?: Spot;
  wait?: 'ok' | 'key' | 'answer';
  /** Bei frühem Loslassen erneut anhalten, wenn der Schritt sonst nicht zu schaffen ist. */
  keepPressed?: boolean;
  options?: readonly string[];
  /** Nummer der richtigen Antwort */
  right?: number;
  /** Was der Lehrer sagt, wenn die Antwort oder die Taste falsch war */
  wrong?: string;
  /** Der Schritt beginnt erst, wenn das stimmt. Bis dahin gibt `coach` der Lektion Rat. */
  when?(game: Game): boolean;
  /** Geschafft, wenn das stimmt. Die Sekunden zählen ab dem Weiterlaufen. Ohne Angabe geht es gleich weiter. */
  until?(game: Game, seconds: number): boolean;
  /** Was der Musterschüler während dieses Schritts tut, wenn die Taste allein nicht genügt */
  student?(game: Game): Partial<Controls>;
}

export const pressed = (c: Controls, key: Key): boolean =>
  key === 'up' ? c.stick > 0 : key === 'down' ? c.stick < 0 : !!c[key];

/** Lässt nur durch, was in dieser Übung schon gelernt ist. */
export const allow = (c: Controls, keys: readonly Key[]): Controls => ({
  stick: (c.stick > 0 && !keys.includes('up')) || (c.stick < 0 && !keys.includes('down')) ? 0 : c.stick,
  brakes: c.brakes && keys.includes('brakes'),
  action: c.action && keys.includes('action'),
  exit: c.exit && keys.includes('exit'),
  ...(c.nudge && keys.includes(c.nudge < 0 ? 'up' : 'down') ? { nudge: c.nudge } : {}),
  dump: !!c.dump && keys.includes('dump'),
  ...(c.side && keys.includes('side') ? { side: true } : {}),
  ...(c.flap && keys.includes('flap') ? { flap: true } : {}),
});

/** Führt durch die Schritte einer Übung. Kennt weder Anzeige noch Tastatur. */
export class Guide {
  private index = 0;
  private begun = false;
  private waiting = false;
  private seconds = 0;
  private released = 0;
  /** Tasten, die beim Anhalten noch gedrückt waren. Sie sind kein Fehler, bis man sie loslässt. Null: noch nicht nachgesehen. */
  private held: readonly Key[] | null = null;
  /** Zuletzt falsch geantwortet oder gedrückt. Zählt hoch, damit die Anzeige jeden Fehler bemerkt. */
  mistakes = 0;

  constructor(private readonly steps: readonly Step[], private readonly game: Game, private readonly onBegin: () => void = () => {}) {
    this.look();
  }

  /** Der laufende Schritt. Null, solange auf seine Stelle gewartet wird oder alles gesagt ist. */
  get step(): Step | null {
    return this.begun ? this.steps[this.index] : null;
  }
  get finished(): boolean {
    return this.index >= this.steps.length;
  }
  /** Das Spiel steht gerade still. */
  get frozen(): boolean {
    return this.waiting;
  }
  get position(): { index: number; count: number } {
    return { index: this.index, count: this.steps.length };
  }

  /** Beginnt den nächsten Schritt, sobald seine Stelle erreicht ist. */
  private look(): void {
    if (this.begun || this.finished) return;
    const step = this.steps[this.index];
    if (step.when && !step.when(this.game)) return;
    this.begun = true;
    this.waiting = step.wait !== undefined;
    this.seconds = 0;
    this.released = 0;
    this.mistakes = 0;
    this.held = null;
    this.onBegin();
  }

  private next(): void {
    this.index++;
    this.begun = false;
    this.waiting = false;
    this.look();
  }

  private go(): void {
    this.waiting = false;
    this.mistakes = 0;
    this.released = 0;
    if (!this.steps[this.index].until) this.next();
  }

  /** Vor jedem Rechenschritt fragen. Null heißt: Das Spiel wartet noch. */
  admit(c: Controls): Controls | null {
    const { step } = this;
    if (!step || !this.waiting) return c;
    this.held = (this.held ?? KEYS).filter((k) => pressed(c, k));
    // Bei einem kurzen Tipp kann die Taste vor dem nächsten Bild schon wieder oben sein.
    // Zum Verstellen des Kreises genügt der Impuls, zum Halten im Geradeausflug nicht.
    const adjusted = this.game.rules.widths && this.game.state.phase === 'circling' &&
      ((step.key === 'up' && c.nudge === -1) || (step.key === 'down' && c.nudge === 1));
    if (step.wait === 'key' && (pressed(c, step.key!) || adjusted)) {
      this.go();
      return c;
    }
    if (step.wait === 'ok' && c.action) this.go();
    else if (step.wait === 'key' && KEYS.some((k) => k !== step.key && k !== 'exit' && pressed(c, k) && !this.held!.includes(k)) && this.mistakes === 0) this.mistakes++;
    return null;
  }

  /** Antwort auf eine Frage. True, wenn sie stimmt. */
  answer(choice: number): boolean {
    const { step } = this;
    if (!step || !this.waiting || step.wait !== 'answer') return false;
    if (choice === step.right) {
      this.go();
      return true;
    }
    this.mistakes++;
    return false;
  }

  /** Beim Zurückspulen wird nicht noch einmal gefragt. */
  hurry(): void {
    while (this.waiting) this.go();
  }

  /** Nach jedem Rechenschritt aufrufen. */
  advance(dt: number, controls: Controls): void {
    const { step } = this;
    // Der Tastendruck eben kann schon den nächsten Schritt begonnen haben, und der wartet selbst auf etwas.
    if (this.waiting) return;
    if (step) {
      this.seconds += dt;
      if (!step.until || step.until(this.game, this.seconds)) this.next();
      else if (step.keepPressed && step.wait === 'key' && step.key) {
        this.released = pressed(controls, step.key) ? 0 : this.released + dt;
        if (this.released >= 0.6) {
          this.waiting = true;
          this.mistakes++;
        }
      }
    } else this.look();
  }
}

/** Was jemand drückt, der genau tut, was der Lehrer sagt */
export function obey(guide: Guide, game: Game): Controls {
  const { step } = guide;
  if (!step) return NO_CONTROLS;
  if (guide.frozen && step.wait === 'ok') return { ...NO_CONTROLS, action: true };
  const c = { ...NO_CONTROLS };
  // Beim Kreisen verstellt derselbe Druck die Weite, wo die Stufe das kennt.
  if (step.key === 'up') Object.assign(c, { stick: 1, nudge: -1 });
  else if (step.key === 'down') Object.assign(c, { stick: -1, nudge: 1 });
  else if (step.key === 'brakes') c.brakes = true;
  else if (step.key && guide.frozen) c[step.key] = true;
  return guide.frozen ? c : { ...c, ...step.student?.(game) };
}
