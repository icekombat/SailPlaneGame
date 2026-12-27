import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { clamp } from '../core/math';
import { NO_CONTROLS, type Controls } from '../core/state';
import { arrivalHeight } from '../flight/flight';
import { above, aloneSince, told, type FlightLesson } from './lesson';

/** Mit dieser Reserve fliegt man los, und so viel davon muss am Platz noch übrig sein. */
export const RESERVE = 200;
export const SAFE = 100;
/** Darüber ist es keine Vorsicht mehr, sondern verlorene Zeit. */
const PLENTY = 350;
const START_HOUR = 17.5;
const SUNSET = 20;
const { secondsPerHour, startHour } = TUNING.day;

const threshold = ({ world }: Game) => world.airfield(1).x - world.airfield(1).halfLength;
/** Der einzige Bart weit und breit */
const bart = ({ air }: Game) => air.thermalsBetween(8100, 8100).find((t) => t.id === 3)!.x;

/** Dieselbe Rechnung wie auf der Platzkarte */
export function homeward(game: Game): { distance: number; arrival: number } {
  const { state: { glider: g }, world } = game;
  const distance = Math.max(0, threshold(game) - g.x);
  return { distance, arrival: arrivalHeight(g, distance, world.heightAt(world.airfield(1).x)) };
}

const overField = ({ state: { glider: g }, world }: Game) => g.alt - world.heightAt(g.x);

/** Wer im Bart gekreist hat und trotzdem zu tief ist, soll sehen, wie weit es reicht. */
const climbedHere = new WeakSet<Game>();
/** Wer hoch genug über die Platzgrenze kam, hat es geschafft. */
const arrived = new WeakSet<Game>();

const nearBart = (game: Game, x: number) => Math.abs(x - bart(game)) < 500;

export const final: FlightLesson = {
  ...told('final'),
  keys: ['up', 'down', 'action', 'exit'],
  pace: 0.85,
  steps: [
    { say: 'Weit hinten liegt dein Platz. Das Schild oben sagt, ob deine Höhe reicht.', spot: 'field', wait: 'ok' },
    { say: 'Noch steht da „Es fehlen“. Die fehlende Höhe holst du unter der Wolke.', spot: 'field', wait: 'ok' },
    {
      say: 'Hier steigt es! Drück {action} und bleib unter der Wolke.',
      key: 'action',
      wait: 'key',
      wrong: 'Fast! Zum Kreisen brauchst du {action}.',
      when: (game) => {
        const { glider: g, phase, circle } = game.state;
        if (phase === 'circling') return nearBart(game, circle!.cx);
        return g.x > bart(game) - 60 && nearBart(game, g.x) && g.lift > 30;
      },
      until: (game) => game.state.phase === 'circling',
    },
    {
      say: 'Jetzt reicht es, sogar mit Polster! Flieg mit {exit} nach Hause.',
      key: 'exit',
      spot: 'field',
      wait: 'key',
      wrong: 'Fast! Zum Weiterfliegen brauchst du {exit}.',
      when: (game) => homeward(game).arrival >= RESERVE,
    },
  ],
  success: (game) => {
    const height = overField(game);
    // Gelandet ist nur, wer ohne das Zeichen des Lehrers losflog.
    if (game.state.phase === 'rollout') return 'Du bist heil daheim. Deine Höhe hat bis zum Platz gereicht.';
    if (height > PLENTY) return 'Sicher daheim! Du hattest viel Höhe übrig, so lange musst du nicht kreisen.';
    return height < 150 ? 'Daheim, aber das war knapp! Mit etwas mehr Polster fliegt es sich ruhiger.' : 'Daheim mit Höhe übrig, genau richtig!';
  },
  weather: 'cumulus',
  // Hier steht genau ein Bart, gut acht Kilometer vor dem Platz. Ein See hält den Rest des Wegs ruhig.
  seed: 209672,
  region: { ...REGIONS.seen, streets: 0, ridges: 0, gaps: 0.862 },
  style: 'own',
  time: (START_HOUR - startHour) * secondsPerHour,
  longest: (SUNSET - START_HOUR) * secondsPerHour,
  field: true,
  start: (game) => above(game, bart(game) - 1500, 540),
  // Die halbe Miete ist die Höhe, die andere der Weg.
  progress: (game) => {
    const { distance, arrival } = homeward(game);
    return clamp((arrival + 200) / (RESERVE + 200), 0, 1) / 2 + clamp(1 - distance / (threshold(game) - bart(game)), 0, 1) / 2;
  },
  end: threshold,
  judge: (game) => {
    const { phase, glider: g, time } = game.state;
    if (phase === 'rollout' || phase === 'finished') return arrived.has(game) ? 'done' : 'ground';
    if (g.x >= threshold(game)) {
      if (overField(game) >= SAFE) arrived.add(game);
      return arrived.has(game) ? 'done' : 'low';
    }
    if (phase === 'circling' && g.lift > 35) climbedHere.add(game);
    if (g.x > bart(game) + 1300 && !climbedHere.has(game) && homeward(game).arrival < 0) return 'past';
    const since = aloneSince(game);
    return since !== null && time - since > final.longest! ? 'late' : null;
  },
  failures: {
    past: 'Du bist am Aufwind vorbeigeflogen. Drück diesmal {action}, sobald es steigt.',
    low: 'Du warst am Platz zu tief. Kreise, bis das Schild grün ist.',
    ground: 'Die Höhe hat nicht bis heim gereicht. Steig erst und lass dann die Nase in Ruhe.',
    late: 'Die Sonne ist untergegangen. Flieg heim, sobald das Schild grün ist.',
  },
  coach: (game, action) => {
    const { glider: g, phase, circle } = game.state;
    const { arrival } = homeward(game);
    const x = bart(game);
    const climbed = climbedHere.has(game);
    if (arrived.has(game)) return 'Du bist am Platz! Lass sie ruhig hinuntergleiten';
    if (phase === 'circling') {
      if (!nearBart(game, circle!.cx)) return 'Hier steigt nichts. Flieg mit {exit} weiter';
      if (arrival >= RESERVE) return 'Das Schild ist grün: Flieg mit {exit} nach Hause';
      if (climbed && Math.max(...circle!.samples.map(Number)) <= 0) return 'Der Aufwind ist vorbei. Flieg mit {exit} weiter';
      return circle!.time < TUNING.circle.period ? 'Du kreist. Schau, wie das Schild sich ändert' : `Beim höchsten Ton ${action}: So steigst du schneller`;
    }
    if (g.x < x + 250 && arrival < SAFE && g.lift > 35) return `Es steigt! ${action}: einkreisen`;
    if (g.x < x && arrival < SAFE) return 'Das Schild sagt noch „Es fehlen“. Flieg zur Wolke';
    if (!climbed && arrival < 0) return 'Du bist schon durch den Aufwind hindurch';
    const { bestSpeed } = TUNING.flight;
    if (g.speed > bestSpeed * 1.2) return 'Zu schnell, das kostet Höhe. Lass die Nase in Ruhe';
    if (g.speed < bestSpeed * 0.82) return 'Zu langsam kommst du nicht weiter. Lass die Nase in Ruhe';
    if (arrival < 0) return g.x < x + 500 ? `Noch zu früh! ${action}: Hol dir mehr Höhe` : 'Zu früh losgeflogen: Das reicht nicht bis heim';
    return arrival < SAFE ? 'Das wird knapp! Ganz ruhig geradeaus' : 'Es reicht! Lass die Nase in Ruhe, so kommst du weit';
  },
  pilot: (game) => {
    const s = game.state;
    let last = 0;
    return (): Controls => {
      const g = s.glider;
      const c = { ...NO_CONTROLS };
      if (s.phase === 'flying') {
        c.action = g.lift > 60 && g.lift < last && homeward(game).arrival < SAFE;
        last = g.lift;
      } else if (s.phase === 'circling') {
        const known = s.circle!.samples.filter((v) => v !== null);
        const [top, low] = [Math.max(...known), Math.min(...known)];
        c.exit = homeward(game).arrival > RESERVE + 20;
        c.action = s.circle!.time > 2.2 && top - low > 25 && g.reading > top - (top - low) * 0.08;
      }
      return c;
    };
  },
};
