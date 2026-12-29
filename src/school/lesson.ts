import type { WeatherKind } from '../air/weather';
import { PLANES, type PlaneId } from '../config/planes';
import { type Region } from '../config/regions';
import type { Rules } from '../config/rules';
import { TUNING } from '../config/tuning';
import { Game } from '../core/game';
import { clamp } from '../core/math';
import type { Controls } from '../core/state';
import type { Mark } from './marks';
import { SCRIPT, type Script } from './script';
import type { Key, Step } from './steps';

export type LessonId = 'steer' | 'sink' | 'circle' | 'landing' | 'solo' | 'cloud' | 'blue' | 'street' | 'slope' | 'wave' | 'glide' | 'speed' | 'final' | 'loading' | 'ballast' | 'numbers' | 'weg' | 'weite' | 'seite' | 'klappen' | 'langsam' | 'acker' | 'lesen' | 'schauer';
/** Warum eine Übung zu Ende ist */
export type Outcome = 'done' | 'past' | 'low' | 'ground' | 'late';

/** Texte kommen mit `...told('…')` aus script.ts. */
interface Basics extends Script {
  id: LessonId;
  /** Ein Satz über diesen Flug, unter dem Merksatz */
  success?: string | ((game: Game) => string);
  /** Landschaft der Übung, bei einer Werkstatt nur der Hintergrund */
  weather: WeatherKind;
  seed: number;
  region: Region;
  /** Erschwernisse und neue Fähigkeiten dieser Übung, sonst wie in der leichtesten Stufe */
  rules?: Rules;
}

/** Ein Muster aus config/planes.ts, auf Wunsch mit vollen Tanks */
export interface LessonPlane {
  id: PlaneId;
  wet?: boolean;
}

export interface FlightLesson extends Basics {
  kind?: 'flight';
  /** Was der Lehrer Schritt für Schritt ansagt, bevor man allein weiterfliegt */
  steps?: readonly Step[];
  /** Alle Tasten, die in dieser Übung wirken. Andere sind gesperrt, damit niemand aus Versehen etwas Unbekanntes tut. */
  keys: readonly Key[];
  /** Langsamer als sonst, damit Neulinge Zeit zum Schauen haben. 0,6 heißt: 60 % des üblichen Tempos */
  pace?: number;
  /** Ringe, Säulen und Pfeile in der Landschaft */
  marks?(game: Game): readonly Mark[];
  /** Womit geflogen wird, sonst das Vereinsflugzeug */
  plane?: LessonPlane;
  /** Vergleichsflug: startet im selben Augenblick am selben Ort und fliegt als Geist mit */
  rival?: LessonPlane & { name: string; pilot(game: Game): () => Controls };
  /** Wie der Fluglehrer vorgeht. `own`: so, wie es `pilot` vorgibt */
  style: 'circle' | 'wave' | 'slope' | 'straight' | 'own';
  pilot?(game: Game): () => Controls;
  /** Uhrzeit als Sekunden seit Tagesbeginn */
  time: number;
  start(game: Game): { x: number; alt: number };
  /** 0..1 */
  progress(game: Game): number;
  /** Hinter dieser Stelle gibt es nichts mehr zu üben */
  end(game: Game): number;
  /** Tiefer darf man nicht geraten */
  floor?(game: Game): number;
  /** Eigenes Urteil, wo die üblichen Regeln nicht passen, etwa weil gelandet werden soll. Ersetzt sie ganz. */
  judge?(game: Game): Outcome | null;
  /** Ab hier darf man nach einem Fehler weiterüben, statt ganz von vorn zu beginnen */
  resume?(game: Game): boolean;
  /** Texte, wenn es nicht geklappt hat */
  failures?: Partial<Record<Exclude<Outcome, 'done'>, string>>;
  /** Nach so vielen Sekunden allein ist Schluss */
  longest?: number;
  /** Zeigt auch die Karte mit dem nächsten Flugplatz */
  field?: boolean;
  coach(game: Game, action: string): string;
}

/** Hier wird nicht geflogen, sondern an Reglern probiert. Die Oberfläche dazu steht in ui/lessons. */
export interface WorkshopLesson extends Basics {
  kind: 'workshop';
}

export type Lesson = FlightLesson | WorkshopLesson;
export const isFlight = (lesson: Lesson): lesson is FlightLesson => lesson.kind !== 'workshop';

export const told = (id: LessonId) => ({ id, ...SCRIPT[id] });

export const only = (region: Region, feature: 'streets' | 'ridges'): Region => ({
  ...region,
  streets: feature === 'streets' ? 1 : 0,
  ridges: feature === 'ridges' ? 1 : 0,
});

/** Ganz ruhige Luft: kein Steigen und kein Sinken, nur das Flugzeug selbst zählt. */
export const calm = (region: Region): Region => ({ ...region, thermals: 0, streets: 0, ridges: 0 });

/** Ort des ersten Barts */
export const FIRST = TUNING.air.cellSize;
/** Alle Höhen über Grund, so wie sie auch der Höhenmesser zeigt */
export const START = 520;
export const CLIMB = 1000;
export const climbed = ({ state: { glider: g }, world }: Game, from: number, to: number) => clamp((g.alt - world.heightAt(g.x) - from) / (to - from), 0, 1);
export const above = (game: Game, x: number, height: number) => ({ x, alt: game.world.heightAt(x) + height });

/** Beim Kreisen gelten überall dieselben Ratschläge. */
export function circling(game: Game, action: string): string | null {
  const { circle, phase } = game.state;
  if (phase !== 'circling' || !circle) return null;
  if (circle.time < TUNING.circle.period) return 'Du kreist. Wo zeigt das Vario das stärkste Steigen?';
  return `Beim stärksten Steigen ${action}. So rückt dein Kreis in die Mitte des Aufwinds`;
}

const build = (lesson: Lesson, plane?: LessonPlane) => {
  const game = new Game(lesson.seed, lesson.weather, lesson.rules, lesson.region, plane ? PLANES[plane.id] : null, plane?.wet);
  game.air.plain = true;
  return game;
};

/** Baut den Übungsflug auf. Er beginnt gleich in der Luft. */
export const lessonGame = (lesson: Lesson) => build(lesson, isFlight(lesson) ? lesson.plane : undefined);

/** Seit wann der Schüler ohne Ansagen fliegt */
const alone = new WeakMap<Game, number>();
/** Zeitpunkt, ab dem allein geflogen wird. Null, solange der Lehrer noch Schritt für Schritt ansagt. */
export const aloneSince = (game: Game): number | null => alone.get(game) ?? null;
export function setAlone(game: Game, on: boolean): void {
  if (on) alone.set(game, game.state.time);
  else alone.delete(game);
}

export function startLesson(lesson: FlightLesson, game: Game): void {
  const { x, alt } = lesson.start(game);
  game.startInAir(x, alt, lesson.time);
  setAlone(game, true);
}

export const LONGEST = 75;

/** Nach jedem Schritt fragen: Ist die Übung geschafft oder gescheitert? */
export function judgeLesson(lesson: FlightLesson, game: Game): Outcome | null {
  if (lesson.judge) return lesson.judge(game);
  const { phase, glider: g, time } = game.state;
  if (phase === 'rollout' || phase === 'finished') return 'ground';
  if (lesson.progress(game) >= 1) return 'done';
  if (g.x > lesson.end(game)) return 'past';
  if (lesson.floor && g.alt < lesson.floor(game)) return 'low';
  // Die Uhr läuft erst, wenn niemand mehr ansagt.
  const since = aloneSince(game);
  return since !== null && time - since > (lesson.longest ?? LONGEST) ? 'late' : null;
}

/** Fliegt das Vergleichsflugzeug bis zum Boden oder bis die Übung vorbei wäre. */
export function flyRival(lesson: FlightLesson, onStart?: (game: Game) => void, onStep?: () => void): Game | null {
  const { rival } = lesson;
  if (!rival) return null;
  const game = build(lesson, rival);
  startLesson(lesson, game);
  onStart?.(game);
  const steer = rival.pilot(game);
  const until = lesson.time + (lesson.longest ?? LONGEST);
  while (game.state.phase !== 'finished' && game.state.time < until) {
    game.step(steer());
    onStep?.();
  }
  return game;
}

const FAILURES: Record<Exclude<Outcome, 'done'>, string> = {
  past: 'Du bist am Aufwind vorbeigeflogen. Kreise ein, sobald das Steigen am stärksten ist.',
  low: 'Du bist unter die Straße gesunken. Bleib höher, dann trägt sie dich.',
  ground: 'Diesmal ging es bis zum Boden. Such zuerst den Aufwind.',
  late: 'Der Aufwind lässt nach. Zentriere früher, dann steigst du schneller.',
};

/** Was nach der Übung zu sagen ist */
export function verdict(lesson: Lesson, outcome: Outcome, game: Game): string {
  if (outcome === 'done') return typeof lesson.success === 'function' ? lesson.success(game) : lesson.success ?? '';
  return (isFlight(lesson) && lesson.failures?.[outcome]) || FAILURES[outcome];
}
