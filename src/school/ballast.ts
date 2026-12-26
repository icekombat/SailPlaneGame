import { PLANES, waterFor } from '../config/planes';
import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { clamp } from '../core/math';
import { NO_CONTROLS, type Controls } from '../core/state';
import { performanceOf, polarOf } from '../flight/polar';
import { above, circling, flyRival, type FlightLesson } from './lesson';

/** Bei keinem anderen Muster macht volles Wasser so viel aus. */
const PLANE = PLANES.discus;
const TANK = waterFor(PLANE);
export const kmh = (speed: number) => Math.round(speed * TUNING.display.speedToKmh);
/** Fahrt des besten Gleitens, gerundet, weil der Fahrtmesser um 1 bis 2 km/h schwankt */
const best = (water: number) => Math.round(kmh(polarOf(PLANE, water).bestSpeed) / 5) * 5;
export const WET = best(TANK);
export const DRY = best(0);

/** Ort des einzigen Barts weit und breit. Er gehört zum Seed. */
export const THERMAL = 43_489;
const FROM = THERMAL - 9000;
/** Hier beginnt der Flug, und auf diese Höhe soll man im Bart wieder zurück. */
export const TOP = 900;
/** So hoch kommt man ungefähr am Bart an. */
const ARRIVAL = 600;
/** Wer so weit davor schon fast trocken ist, hat den Vorsprung verschenkt. */
const TOO_EARLY = THERMAL - 2500;
/** Ab hier zählt nur noch, wer besser steigt. */
export const NEAR = THERMAL - 700;

export const height = ({ state: { glider: g }, world }: Game) => g.alt - world.heightAt(g.x);

/** Geradeaus bis in den Bart, dann kreisen und beim stärksten Steigen zentrieren, auf Wunsch mit etwas Verspätung. */
export function climb({ state: s }: Game, reaction = 0): () => Controls {
  let last = 0;
  let due = Infinity;
  const wanted = (): boolean => {
    const { lift, reading } = s.glider;
    const falling = lift < last;
    last = lift;
    if (s.phase === 'flying') return lift > 20 && falling;
    if (s.phase !== 'circling' || s.circle!.time < TUNING.circle.period) return false;
    const known = s.circle!.samples.filter((v): v is number => v !== null);
    const [low, top] = [Math.min(...known), Math.max(...known)];
    return top - low > 12 && reading > top - (top - low) * 0.08;
  };
  return () => {
    if (wanted() && due === Infinity) due = s.time + reaction;
    const action = s.time >= due;
    if (action) due = Infinity;
    return { ...NO_CONTROLS, action };
  };
}

export interface Moment {
  x: number;
  height: number;
  speed: number;
}

let track: Moment[] | null = null;
/** Der ganze Flug des leichten Flugzeugs, ein Eintrag je Schritt. Er ist immer gleich, einmal rechnen genügt. */
function rivalTrack(): Moment[] {
  if (track) return track;
  const flight: Moment[] = [];
  let game: Game;
  const note = () => flight.push({ x: game.state.glider.x, height: height(game), speed: game.state.glider.speed });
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

/** Wie hoch das leichte Flugzeug sein wird, wenn es an diese Stelle kommt */
export const rivalHeightAt = (x: number) => (rivalTrack().find((m) => m.x >= x) ?? rivalTrack()[0]).height;

const isUp = (x: number, h: number) => x > NEAR && h >= TOP;

export const ballast: FlightLesson = {
  id: 'ballast',
  name: 'Wasserballast',
  labels: ['Warum freiwillig schwerer?', 'Was du siehst', 'So fliegst du'],
  why: `In die Flügel passt Wasser. Damit gleitet ein Segelflugzeug genauso weit, aber schneller: dein ${PLANE.name} am besten mit rund ${WET} statt ${DRY} km/h.`,
  look: 'Neben dir startet dasselbe Flugzeug ohne Wasser. Im Gleiten fällt es zurück. Im Aufwind ist es im Vorteil, denn wer leicht ist, steigt besser.',
  fly: 'Gleite mit vollen Tanks zur Wolke und kreise dort ein. Das Steigen ist schwach, also lass mit der Taste „Wasser“ den Ballast ab. Dann zentriere.',
  goal: `Sei zuerst wieder auf ${TOP} m Höhe`,
  success: `Schwer gleitet man schneller, leicht steigt man besser. Am weitesten kommt der ${PLANE.name} voll mit rund ${WET} km/h, leer mit ${DRY}. Bei starkem Steigen behält man das Wasser, vor der Landung lässt man es ab.`,
  weather: 'cumulus',
  seed: 21145,
  // Ein einzelner schwacher Bart. Erst ab dem dritten Abschnitt gibt es so weder Hang noch Wolkenstraße.
  region: { ...REGIONS.heide, streets: 0, ridges: 0, gaps: 0.8, thermals: 0.26 },
  plane: { id: PLANE.id, wet: true },
  // Reagiert wie ein geübter Mensch, nicht wie eine Maschine: So bleibt Zeit, das Ablassen in Ruhe zu finden.
  rival: { id: PLANE.id, name: 'ohne Wasser', pilot: (game) => climb(game, 0.35) },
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
  progress(game) {
    const way = clamp((game.state.glider.x - FROM) / (NEAR - FROM), 0, 1);
    return way < 1 ? way / 2 : 0.5 + clamp((height(game) - ARRIVAL) / (TOP - ARRIVAL), 0, 1) / 2;
  },
  end: () => THERMAL + 1300,
  judge(game) {
    const { phase, time, glider: g } = game.state;
    if (phase === 'rollout' || phase === 'finished') return 'ground';
    if (isUp(g.x, height(game))) return 'done';
    const other = rivalNow(game);
    if (isUp(other.x, other.height) || time - ballast.time > ballast.longest!) return 'late';
    if (g.x > ballast.end(game)) return 'past';
    return g.water! < TANK / 4 && g.x < TOO_EARLY ? 'low' : null;
  },
  failures: {
    // Kein eigener Grund im Fundament: `low` heißt hier, dass zu wenig Wasser an Bord ist.
    low: 'Das Wasser war zu früh weg. Ohne Ballast bist du nicht schneller als das andere Flugzeug. Behalte es bis zur Wolke.',
    late: 'Das leichte Flugzeug war vor dir oben. Mit Wasser steigst du hier kaum: Lass es gleich nach dem Einkreisen ab, dann zentriere.',
    past: 'Du bist am Aufwind vorbeigeflogen. Kreise unter der Wolke ein, sobald es steigt.',
    ground: 'Diesmal ging es bis zum Boden. Flieg ruhig geradeaus bis unter die Wolke. Erst dort lohnt sich das Kreisen.',
  },
  coach(game, action) {
    const { phase, time, glider: g } = game.state;
    if (phase === 'circling') {
      if (g.x < NEAR) return 'Hier steigt nichts. Flieg weiter geradeaus bis zur Wolke';
      if (g.dumping) return 'Das Wasser läuft aus. Gleich steigst du besser';
      return g.water ? 'Zu schwer für den schwachen Aufwind: Jetzt Wasser ablassen' : circling(game, action)!;
    }
    if (g.lift > 20) return `Es steigt! ${action}: einkreisen`;
    if (g.x > THERMAL) return 'Du bist schon durch den Aufwind hindurch';
    if (g.brakes > 0.5) return 'Bremsklappen wieder rein, sie kosten dich viel Höhe';
    const ratio = g.speed / performanceOf(g).bestSpeed;
    if (ratio > 1.35 || ratio < 0.8) return 'Lass das Steuer los: So gleitest du von selbst am weitesten';
    if (g.dumping && g.x < TOO_EARLY) return 'Zu früh! Schließ das Wasser wieder, es macht dich schnell';
    if (g.x > THERMAL - 2000) return 'Gleich kommt der Aufwind. Einkreisen, sobald es steigt';
    if (time - ballast.time < 5) return 'Volle Tanks: Du gleitest schneller als das leichte Flugzeug';
    return 'Ihr verliert je Kilometer fast gleich viel Höhe, aber du bist früher da';
  },
};
