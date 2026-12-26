import { cloudBase } from '../air/day';
import { streetOnLeg } from '../air/streets';
import { crestsOnLeg } from '../air/waves';
import type { WeatherKind } from '../air/weather';
import { REGIONS, type Region } from '../config/regions';
import { TUNING } from '../config/tuning';
import { Game } from '../core/game';
import { clamp } from '../core/math';
import { ridgeOnLeg } from '../world/ridges';

export type LessonId = 'cloud' | 'blue' | 'street' | 'slope' | 'wave';
/** Warum eine Übung zu Ende ist */
export type Outcome = 'done' | 'past' | 'low' | 'ground' | 'late';

export interface Lesson {
  id: LessonId;
  name: string;
  /** Woher der Aufwind kommt, woran man ihn erkennt, wie man ihn fliegt */
  why: string;
  look: string;
  fly: string;
  goal: string;
  success: string;
  weather: WeatherKind;
  seed: number;
  region: Region;
  /** Wie der Fluglehrer vorgeht */
  style: 'circle' | 'wave' | 'slope' | 'straight';
  /** Uhrzeit als Sekunden seit Tagesbeginn */
  time: number;
  start(game: Game): { x: number; alt: number };
  /** 0..1 */
  progress(game: Game): number;
  /** Hinter dieser Stelle gibt es nichts mehr zu üben */
  end(game: Game): number;
  /** Tiefer darf man nicht geraten */
  floor?(game: Game): number;
  coach(game: Game, action: string): string;
}

const only = (region: Region, feature: 'streets' | 'ridges'): Region => ({
  ...region,
  streets: feature === 'streets' ? 1 : 0,
  ridges: feature === 'ridges' ? 1 : 0,
});

const FIRST = TUNING.air.cellSize;
/** Alle Höhen über Grund, so wie sie auch der Höhenmesser zeigt */
const START = 520;
const CLIMB = 1000;
const climbed = ({ state: { glider: g }, world }: Game, from: number, to: number) => clamp((g.alt - world.heightAt(g.x) - from) / (to - from), 0, 1);
const above = (game: Game, x: number, height: number) => ({ x, alt: game.world.heightAt(x) + height });

/** Beim Kreisen gelten überall dieselben Ratschläge. */
function circling(game: Game, action: string): string | null {
  const { circle, phase } = game.state;
  if (phase !== 'circling' || !circle) return null;
  if (circle.time < TUNING.circle.period) return 'Du kreist. Hör zu: Wo ist der Ton am höchsten?';
  return `Beim höchsten Ton ${action}: So rückt dein Kreis in die Mitte des Aufwinds`;
}

const street = (game: Game) => streetOnLeg(game.world, 0)!;
const ridge = (game: Game) => ridgeOnLeg(game.world, 0)!;
const crest = (game: Game) => crestsOnLeg(game.world, 0)[0];
const WAVE_GOAL = 2100;
const WAVE_START = 1150;

export const LESSONS: readonly Lesson[] = [
  {
    id: 'cloud',
    name: 'Thermik unter Wolken',
    why: 'Die Sonne wärmt den Boden. Warme Luft löst sich und steigt wie in einem Schlauch auf, Segelflieger nennen ihn „Bart“.',
    look: 'Oben kühlt die Luft ab und wird zur Haufenwolke. Unter prallen Wolken mit glatter Unterseite steigt es, unter zerfransten nicht mehr.',
    fly: 'Flieg unter die Wolke. Sobald es steigt, kreist du ein und schiebst den Kreis dorthin, wo der Ton am höchsten ist.',
    goal: `Steig auf ${CLIMB} m`,
    success: 'So gewinnst du Höhe ganz ohne Motor. Oben fliegst du weiter zur nächsten Wolke.',
    weather: 'cumulus',
    seed: 7,
    region: only(REGIONS.heide, 'streets'),
    style: 'circle',
    time: 0,
    start: (game) => above(game, FIRST - 1500, START),
    progress: (game) => climbed(game, START, CLIMB),
    end: () => FIRST + 1300,
    coach: (game, action) => {
      const { glider: g } = game.state;
      return circling(game, action)
        ?? (g.lift > 35 ? `Es steigt! ${action}: einkreisen` : g.x < FIRST ? 'Dein Segelflugzeug sinkt immer ein wenig. Unter der Wolke voraus steigt die Luft' : 'Du bist schon durch den Aufwind hindurch');
    },
  },
  {
    id: 'blue',
    name: 'Thermik ohne Wolken',
    why: 'An trockenen Tagen steigt die Luft genauso auf, nur bildet sich oben keine Wolke. Das heißt „Blauthermik“.',
    look: 'Kreisende Bussarde sind deine Wegweiser, denn auch sie sparen sich das Flattern. In der Flugschule siehst du außerdem die Luft flimmern.',
    fly: 'Flieg zu den Vögeln, achte auf das Vario und kreise ein, sobald es steigt. Zentriert wird wie unter der Wolke.',
    goal: `Steig auf ${CLIMB} m`,
    success: 'Bussarde lügen nie: Wo sie kreisen, steigt es auch für dich.',
    weather: 'blue',
    seed: 11,
    region: only(REGIONS.rhoen, 'streets'),
    style: 'circle',
    time: 0,
    start: (game) => above(game, FIRST - 1500, START),
    progress: (game) => climbed(game, START, CLIMB),
    end: () => FIRST + 1300,
    coach: (game, action) => {
      const { glider: g } = game.state;
      return circling(game, action)
        ?? (g.lift > 35 ? `Hier steigt es! ${action}: einkreisen` : g.x < FIRST ? 'Keine Wolke am Himmel. Siehst du die Bussarde kreisen? Flieg zu ihnen' : 'Du bist schon durch den Aufwind hindurch');
    },
  },
  {
    id: 'street',
    name: 'Wolkenstraße',
    why: 'Weht der Wind gleichmäßig, reihen sich die Aufwinde hintereinander auf. Unter der ganzen Reihe steigt die Luft.',
    look: 'Viele Wolken stehen dicht an dicht in einer Linie, wie an einer Schnur gezogen.',
    fly: 'Hier brauchst du nicht zu kreisen. Bleib hoch, dicht unter den Wolken, und flieg einfach geradeaus.',
    goal: 'Flieg geradeaus bis ans Ende der Straße',
    success: 'Kilometerweit geradeaus und kaum Höhe verloren. So fliegt man große Strecken.',
    weather: 'cumulus',
    seed: 3,
    region: only(REGIONS.heide, 'streets'),
    style: 'straight',
    time: 2 * TUNING.day.secondsPerHour,
    start: (game) => ({ x: street(game).from - 300, alt: cloudBase(13, game.world.region) * 0.82 }),
    progress: (game) => {
      const { from, to } = street(game);
      return clamp((game.state.glider.x - from) / (to - 500 - from), 0, 1);
    },
    end: () => Infinity,
    floor: (game) => cloudBase(13, game.world.region) * TUNING.street.lowest,
    coach: (game) => {
      const { glider: g, phase, hour } = game.state;
      if (phase === 'circling') return 'Kreisen ist hier nicht nötig. Flieg weiter geradeaus';
      if (g.alt < cloudBase(hour, game.world.region) * TUNING.street.fullFrom) return 'Du wirst tief. Weiter oben trägt die Straße besser: Nimm die Nase hoch';
      return g.lift > 20 ? 'Die ganze Reihe trägt: Einfach geradeaus bleiben' : 'Voraus beginnt die Wolkenstraße. Bleib hoch';
    },
  },
  {
    id: 'slope',
    name: 'Hangflug im Wind',
    why: 'Trifft Wind auf einen Hang, muss die Luft nach oben ausweichen. Solange er weht, trägt der Hang.',
    look: 'Helle Streifen zeigen dir hier, wie der Wind den Hang hinaufzieht. Es steigt auf der Seite, auf die der Wind trifft.',
    fly: 'Bleib dicht über dem Gelände und folge ihm mit ruhigem Steuer. Zu hoch über dem Hang hört der Aufwind auf.',
    goal: 'Flieg am Hang entlang bis ans Ende',
    success: 'Der Hang trägt auch dann, wenn die Sonne einmal keine Thermik macht.',
    weather: 'windy',
    seed: 5,
    region: only(REGIONS.rhoen, 'ridges'),
    style: 'slope',
    time: 2 * TUNING.day.secondsPerHour,
    start: (game) => above(game, ridge(game).from - 500, 330),
    progress: (game) => {
      const { from, to } = ridge(game);
      return clamp((game.state.glider.x - from) / (to - 900 - from), 0, 1);
    },
    end: () => Infinity,
    coach: (game) => {
      const { glider: g, phase } = game.state;
      const agl = g.alt - game.world.heightAt(g.x);
      if (phase === 'circling') return 'Am langen Hang brauchst du nicht zu kreisen. Flieg weiter geradeaus';
      if (g.x < ridge(game).from + 400) return 'Voraus trifft der Wind auf den Hang und muss nach oben';
      if (agl < 90) return 'Vorsicht, sehr tief! Nase hoch';
      return agl > 330 ? 'Zu hoch: Dichter am Hang trägt der Wind besser' : 'Der Wind trägt dich. Folge dem Gelände';
    },
  },
  {
    id: 'wave',
    name: 'Leewelle',
    why: 'Bei starkem Wind schwingt die Luft hinter einem Gebirge auf und ab, wie Wasser hinter einem Stein im Bach.',
    look: 'Glatte Wolken wie Linsen stehen still am Himmel, obwohl es stürmt. Darunter steigt es, dazwischen sinkt es.',
    fly: 'Quere das Sinken hinter dem Berg zügig. Dann steigt es ganz ruhig und viel höher als jede Thermik. Kreise unter der Linse, zentrieren ist nicht nötig.',
    goal: `Steig über die Wolken auf ${WAVE_GOAL} m`,
    success: 'In der Welle sind Segelflieger schon höher als Verkehrsflugzeuge geflogen. Im Spiel findest du sie bei starkem Wind in den Alpen und im Harz.',
    weather: 'windy',
    seed: 4,
    // Ohne Bärte dazwischen, hier geht es nur um die Welle.
    region: { ...REGIONS.alpen, thermals: 0 },
    style: 'wave',
    time: 2 * TUNING.day.secondsPerHour,
    start: (game) => above(game, ridge(game).to - 700, WAVE_START),
    progress: (game) => climbed(game, WAVE_START, WAVE_GOAL),
    end: (game) => crest(game).x + 1500,
    coach: (game, action) => {
      const { glider: g, phase } = game.state;
      const { x } = crest(game);
      if (phase === 'circling') return g.lift > 40 ? 'Ruhig wie Seide: Einfach weiterkreisen, es geht bis über die Wolken' : 'Hier trägt es kaum. Flieg weiter unter die Linsenwolke';
      if (g.lift > 60) return `Die Welle! ${action}: einkreisen`;
      return g.x < x ? 'Hinter dem Berg sinkt es zuerst. Flieg zügig zur Linsenwolke' : 'Du bist schon hinter der Welle';
    },
  },
];

/** Baut den Übungsflug auf. Er beginnt gleich in der Luft. */
export const lessonGame = (lesson: Lesson) => new Game(lesson.seed, lesson.weather, undefined, lesson.region);

export function startLesson(lesson: Lesson, game: Game): void {
  const { x, alt } = lesson.start(game);
  game.startInAir(x, alt, lesson.time);
}

const LONGEST = 75;

/** Nach jedem Schritt fragen: Ist die Übung geschafft oder gescheitert? */
export function judgeLesson(lesson: Lesson, game: Game): Outcome | null {
  const { phase, glider: g, time } = game.state;
  if (phase === 'rollout' || phase === 'finished') return 'ground';
  if (lesson.progress(game) >= 1) return 'done';
  if (g.x > lesson.end(game)) return 'past';
  if (lesson.floor && g.alt < lesson.floor(game)) return 'low';
  return time - lesson.time > LONGEST ? 'late' : null;
}

export const FAILURES: Record<Exclude<Outcome, 'done'>, string> = {
  past: 'Du bist am Aufwind vorbeigeflogen. Kreise ein, sobald das Steigen am stärksten ist.',
  low: 'Du bist unter die Straße gesunken. Bleib höher, dann trägt sie dich.',
  ground: 'Diesmal ging es bis zum Boden. Such zuerst den Aufwind.',
  late: 'Der Aufwind lässt nach. Zentriere früher, dann steigst du schneller.',
};
