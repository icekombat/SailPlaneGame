import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { NO_CONTROLS, type Controls } from '../core/state';
import { createInstructor } from './instructor';
import { aloneSince, judgeLesson, lessonGame, setAlone, startLesson, type FlightLesson, type Outcome } from './lesson';
import { allow, Guide, obey } from './steps';

/** Ein Übungsflug: erst Schritt für Schritt mit dem Lehrer, danach allein bis zum Ziel. */
export class LessonRun {
  readonly game: Game;
  /** Fehlt, wenn der Lehrer vormacht oder die Lektion keine Schritte hat */
  readonly guide: Guide | null;
  outcome: Outcome | null = null;
  /** Was zuletzt gedrückt war, auch beim Vormachen */
  last: Controls = NO_CONTROLS;
  private readonly teacher: (() => Controls) | null;
  private readonly log: Controls[] = [];
  /** An diesen Stellen im Protokoll begann ein Schritt. Von dort geht es nach einem Fehler weiter. */
  private readonly marks: number[] = [];
  /** Stelle, die die Lektion selbst als Wiedereinstieg nennt. Von dort darf man beliebig oft üben. */
  private checkpoint: number | null = null;

  constructor(readonly lesson: FlightLesson, readonly demo = false, replay: readonly Controls[] = [], private readonly failed: readonly number[] = []) {
    this.game = lessonGame(lesson);
    startLesson(lesson, this.game);
    this.teacher = demo ? createInstructor(lesson, this.game) : null;
    this.guide = demo || !lesson.steps?.length ? null : new Guide(lesson.steps, this.game, () => this.mark());
    if (this.guide) setAlone(this.game, false);
    // Dieselbe Eingabe ergibt immer denselben Flug. So lässt sich jede Stelle wiederfinden.
    for (const c of replay) {
      this.guide?.hurry();
      this.release();
      this.fly(c);
    }
    this.outcome = null;
  }

  /** Hat der Lehrer alles gesagt? Dann beginnt hier der Flug allein. */
  private release(): void {
    if (!this.guide?.finished || aloneSince(this.game) !== null) return;
    setAlone(this.game, true);
    this.mark();
  }

  private mark(): void {
    if (this.marks.at(-1) !== this.log.length) this.marks.push(this.log.length);
  }

  private fly(c: Controls): void {
    this.last = c;
    this.log.push(c);
    this.game.step(c);
    this.guide?.advance(TUNING.step, c);
    this.release();
    if (this.checkpoint === null && this.lesson.resume?.(this.game)) {
      this.mark();
      this.checkpoint = this.log.length;
    }
    const outcome = judgeLesson(this.lesson, this.game);
    // Solange der Lehrer noch etwas zu sagen hat, ist die Übung nicht geschafft, außer man steht schon am Boden.
    if (outcome !== 'done' || !this.guide || this.guide.finished || this.game.state.phase === 'rollout') this.outcome = outcome;
  }

  /** Ein Rechenschritt. False, wenn das Spiel gerade auf den Schüler wartet. */
  tick(controls: Controls): boolean {
    if (this.teacher) {
      this.fly(this.teacher());
      return true;
    }
    const { guide } = this;
    // „Verstanden“ darf man immer drücken, auch wenn die Taste im Flug noch gesperrt ist.
    const c = guide?.frozen && guide.step!.wait === 'ok' ? controls : allow(controls, this.lesson.keys);
    const admitted = guide ? guide.admit(c) : c;
    this.release();
    if (admitted) this.fly(admitted);
    return admitted !== null;
  }

  /** Bis hierhin kann man nach einem Fehler zurück, ohne ganz von vorn anzufangen. */
  get canRewind(): boolean {
    return !this.demo && this.target > 0;
  }

  private get target(): number {
    // Wer an derselben Stelle schon einmal gescheitert ist, bekommt einen Schritt mehr Anlauf.
    const marks = this.marks.filter((m) => !this.failed.includes(m));
    return marks.at(-1) ?? 0;
  }

  rewind(): LessonRun {
    const to = this.target;
    return new LessonRun(this.lesson, false, this.log.slice(0, to), to === this.checkpoint ? this.failed : [...this.failed, to]);
  }
}

/** Musterschüler: tut, was der Lehrer sagt, und fliegt danach so wie der Lehrer selbst. Für Tests und Bildproben. */
export function createStudent(run: LessonRun): () => Controls {
  let alone: (() => Controls) | null = null;
  return () => {
    const { guide, game, lesson } = run;
    if (guide && !guide.finished) {
      if (guide.frozen && guide.step!.wait === 'answer') guide.answer(guide.step!.right!);
      return obey(guide, game);
    }
    alone ??= createInstructor(lesson, game);
    return alone();
  };
}
