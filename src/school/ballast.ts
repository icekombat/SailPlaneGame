import { PLANES, waterFor } from '../config/planes';
import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { clamp } from '../core/math';
import { NO_CONTROLS, type Controls } from '../core/state';
import { performanceOf } from '../flight/polar';
import { above, circling, flyRival, told, type FlightLesson } from './lesson';

/** Bei keinem anderen Muster macht volles Wasser so viel aus. */
const PLANE = PLANES.discus;
export const TANK = waterFor(PLANE);

/** Ort des einzigen Barts weit und breit. Er gehört zum Seed. */
export const THERMAL = 43_489;
const FROM = THERMAL - 9000;
/** Hier beginnt der Flug, und auf diese Höhe soll man im Bart wieder zurück. */
export const TOP = 900;
/** Wer so weit davor schon fast trocken ist, hat den Vorsprung verschenkt. */
const TOO_EARLY = THERMAL - 2500;
/** Ab hier zählt nur noch, wer besser steigt. */
export const NEAR = THERMAL - 700;
/** Hier etwa steigt die Luft am stärksten: der Augenblick zum Einkreisen */
const CIRCLE_AT = THERMAL - 40;
/** Das leichte Flugzeug kreist etwas später ein und zentriert nicht. So gewinnt, wer mitmacht, auch ohne Feingefühl. */
const RIVAL_AT = THERMAL + 60;
/** So lange kreist man schwer, bis der Lehrer anhält: gut eine Runde */
const FEEL = 2.6;

export const height = ({ state: { glider: g }, world }: Game) => g.alt - world.heightAt(g.x);
const near = ({ state: { glider: g } }: Game) => Math.abs(g.x - THERMAL) < 600;
const lifting = ({ state: { glider: g } }: Game) => g.lift > 20;

/** Geradeaus bis in den Bart, dort einkreisen und dann beim stärksten Steigen zentrieren. */
function climb({ state: s }: Game): () => Controls {
  return () => {
    const { x, lift, reading } = s.glider;
    let action = s.phase === 'flying' && x >= CIRCLE_AT && lift > 20;
    if (s.phase === 'circling' && s.circle!.time >= TUNING.circle.period) {
      const known = s.circle!.samples.filter((v): v is number => v !== null);
      const [low, top] = [Math.min(...known), Math.max(...known)];
      action = top - low > 12 && reading > top - (top - low) * 0.08;
    }
    return { ...NO_CONTROLS, action };
  };
}

/** Das Vergleichsflugzeug: einmal einkreisen und dann brav weiterkreisen */
function plain({ state: s }: Game): () => Controls {
  let circled = false;
  return () => {
    const action = !circled && s.phase === 'flying' && s.glider.x >= RIVAL_AT;
    circled ||= action;
    return { ...NO_CONTROLS, action };
  };
}

export interface Moment {
  x: number;
  height: number;
}

let track: Moment[] | null = null;
/** Der ganze Flug des leichten Flugzeugs, ein Eintrag je Schritt. Er ist immer gleich, einmal rechnen genügt. */
function rivalTrack(): Moment[] {
  if (track) return track;
  const flight: Moment[] = [];
  let game: Game;
  const note = () => flight.push({ x: game.state.glider.x, height: height(game) });
  flyRival(ballast, (g) => {
    game = g;
    note();
  }, note);
  return (track = flight);
}

/** Wo das leichte Flugzeug gerade ist */
export function rivalNow({ state }: Game): Moment {
  const flight = rivalTrack();
  return flight[clamp(Math.round((state.time - ballast.time) / TUNING.step), 0, flight.length - 1)];
}

const isUp = (x: number, h: number) => x > NEAR && h >= TOP;

/**
 * Warum der Lehrer an zwei Stellen nicht anhält, wenn der Schüler schon weiter ist, und warum ein Fehlschlag
 * verschieden klingt: Schritte und Texte kennen das Spiel nicht, `when` und `judge` merken es sich hier.
 */
const seen = { circled: false, dumped: false, reason: 'kept' as 'kept' | 'still' | 'out' | 'slow' };

export const ballast: FlightLesson = {
  ...told('ballast'),
  keys: ['up', 'down', 'action', 'exit', 'dump'],
  success: 'Mit Wasser warst du schneller da. Ohne Wasser bist du flott gestiegen.',
  weather: 'cumulus',
  seed: 21145,
  // Ein einzelner schwacher Bart, sonst nichts, was trägt
  region: { ...REGIONS.heide, streets: 0, ridges: 0, gaps: 0.8, thermals: 0.26 },
  plane: { id: PLANE.id, wet: true },
  rival: { id: PLANE.id, name: 'ohne Wasser', pilot: (game) => plain(game) },
  style: 'own',
  pilot(game) {
    const steer = climb(game);
    return () => {
      const { phase, phaseTime, glider: g } = game.state;
      return { ...steer(), dump: phase === 'circling' && phaseTime > 0.8 && !!g.water && !g.dumping };
    };
  },
  time: 0,
  longest: 45,
  start(game) {
    // Die Plätze davor hat hier niemand überflogen, sonst käme gleich eine Meldung dazu.
    game.state.airfieldsPassed = game.world.nextAirfield(FROM).index - 1;
    return above(game, FROM, TOP);
  },
  steps: [
    { say: 'Deine Flügel sind voll Wasser. Das andere Flugzeug ist leer.', spot: 'water', wait: 'ok' },
    { say: 'Schau zurück: Schwer bist du schneller.', spot: 'live', until: (_, s) => s > 4.5 },
    {
      get say() {
        return seen.circled ? 'Gut, du kreist schon. Das Gewicht merkst du gleich.' : 'Es steigt! Drück {action}, dann kreist du hier.';
      },
      key: 'action',
      get wait() {
        return seen.circled ? undefined : 'key';
      },
      wrong: 'Fast! Diesmal brauchst du {action}.',
      when(game) {
        const { phase, glider: g } = game.state;
        seen.circled = phase === 'circling';
        return seen.circled ? near(game) : g.x >= CIRCLE_AT && lifting(game);
      },
    },
    {
      get say() {
        return seen.dumped ? 'Dein Wasser läuft schon aus. Gleich steigst du besser.' : 'Jetzt stört das Gewicht beim Steigen. Lass das Wasser mit {dump} ab.';
      },
      key: 'dump',
      spot: 'live',
      get wait() {
        return seen.dumped ? undefined : 'key';
      },
      wrong: 'Fast! Diesmal brauchst du {dump}.',
      when(game) {
        const { phase, phaseTime, glider: g } = game.state;
        seen.dumped = !g.water || !!g.dumping;
        return phase === 'circling' && near(game) && phaseTime > (seen.dumped ? 0.5 : FEEL);
      },
    },
    { say: 'Prima! Schau auf die Balken: Wer ist zuerst oben?', spot: 'live', until: (_, s) => s > 3 },
  ],
  progress(game) {
    const way = clamp((game.state.glider.x - FROM) / (NEAR - FROM), 0, 1);
    return way < 1 ? way / 2 : 0.5 + clamp((height(game) - 600) / (TOP - 600), 0, 1) / 2;
  },
  end: () => THERMAL + 1300,
  judge(game) {
    const { phase, time, glider: g } = game.state;
    if (phase === 'rollout' || phase === 'finished') return 'ground';
    if (isUp(g.x, height(game))) return 'done';
    const other = rivalNow(game);
    if (isUp(other.x, other.height) || time - ballast.time > ballast.longest!) {
      // Wer weitab kreist, dem hilft kein Rat zum Wasser.
      if (phase === 'circling' && !near(game)) seen.reason = 'still';
      else seen.reason = g.water! > TANK / 4 && !g.dumping ? 'kept' : phase !== 'circling' ? 'out' : 'slow';
      return 'late';
    }
    if (g.x > ballast.end(game)) return 'past';
    return g.water! < TANK / 4 && g.x < TOO_EARLY ? 'low' : null;
  },
  failures: {
    // Kein eigener Grund im Fundament: `low` heißt hier, dass zu wenig Wasser an Bord ist.
    low: 'Das Wasser war zu früh weg. Behalte es, bis du unter der Wolke kreist.',
    get late() {
      return {
        kept: 'Mit vollen Flügeln steigst du kaum. Drück im Aufwind {dump}.',
        still: 'Dort steigt nichts. Kreise erst, wenn du den hellen Ton hörst.',
        out: 'Das leichte Flugzeug war zuerst oben. Bleib im Kreis, solange es steigt.',
        slow: 'Ganz knapp! Drück {action}, sobald der Ton am höchsten ist.',
      }[seen.reason];
    },
    past: 'Du bist am Aufwind vorbeigeflogen. Drück {action}, sobald es steigt.',
    ground: 'Diesmal ging es bis zum Boden. Kreise nur dort, wo es steigt.',
  },
  coach(game, action) {
    const { phase, time, glider: g } = game.state;
    if (phase === 'circling') {
      if (!near(game)) return 'Hier steigt nichts. Mit {exit} fliegst du weiter.';
      if (g.dumping) return 'Das Wasser läuft aus. Gleich steigst du besser.';
      return g.water ? 'Zu schwer zum Steigen: {dump} lässt das Wasser ab.' : circling(game, action)!;
    }
    if (lifting(game)) return `Es steigt! ${action}: kreisen`;
    if (g.x > THERMAL) return 'Du bist schon am Aufwind vorbei.';
    if (g.dumping && g.x < TOO_EARLY) return 'Zu früh! {dump} macht das Wasser wieder zu.';
    const ratio = g.speed / performanceOf(g).bestSpeed;
    if (ratio > 1.35 || ratio < 0.8) return 'Lass los: So fliegst du von selbst am weitesten.';
    if (g.x > THERMAL - 2000) return 'Gleich kommt der Aufwind. Warte, bis es steigt.';
    return time - ballast.time < 9 ? 'Volle Flügel: Du bist schneller als das leichte Flugzeug.' : 'Du bist weit voraus. Lass das Flugzeug einfach fliegen.';
  },
};
