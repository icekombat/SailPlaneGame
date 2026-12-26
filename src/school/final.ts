import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { clamp } from '../core/math';
import { NO_CONTROLS, type Controls } from '../core/state';
import { arrivalHeight } from '../flight/flight';
import { above, circling, type FlightLesson } from './lesson';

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
export const tens = (metres: number) => Math.round(metres / 10) * 10;

/** Wer im Bart gekreist hat und trotzdem zu tief ist, soll sehen, wie weit es reicht. */
const climbedHere = new WeakSet<Game>();

export const final: FlightLesson = {
  id: 'final',
  name: 'Endanflug',
  labels: ['Die Rechnung', 'Worauf du schaust', 'So fliegst du'],
  why: 'Reicht die Höhe bis nach Hause? Je Kilometer brauchst du hier rund 70 m, etwas Abwind schon mitgerechnet. Dazu kommen 200 m Reserve.',
  look: 'Die Karte mit dem Platz rechnet mit: „Zu tief, −140 m“ heißt, so viel fehlt dir. „Reicht, +200 m“ heißt, so hoch kommst du an.',
  fly: 'Steig unter der Wolke, bis dir die Reserve genügt. Dann flieg mit → oder „Weiter“ los und lass die Nase in Ruhe. Um 20 Uhr geht die Sonne unter.',
  goal: `Komm mit ${SAFE} m Höhe heim`,
  success: (game) => {
    const height = tens(overField(game));
    if (height > PLENTY - 50) return `Sicher daheim, aber mit ${height} m viel höher als nötig. Rund 70 m je Kilometer und ${RESERVE} m Reserve genügen, alles darüber kostet nur Zeit.`;
    return `${height < 150 ? `Mit ${height} m über dem Platz, aber das war knapp.` : `Mit ${height} m über dem Platz, genau richtig!`} Merke dir für dieses Flugzeug: rund 70 m Höhe je Kilometer, dazu ${RESERVE} m Reserve.`;
  },
  weather: 'cumulus',
  // Hier steht genau ein Bart, gut acht Kilometer vor dem Platz. Ein See hält den Rest des Wegs ruhig.
  seed: 209672,
  region: { ...REGIONS.seen, streets: 1, ridges: 0, street: { minLength: 0, maxLength: 0 }, gaps: 0.862 },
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
    if (phase === 'rollout' || phase === 'finished') return 'ground';
    if (g.x >= threshold(game)) return overField(game) >= SAFE ? 'done' : 'low';
    if (phase === 'circling' && g.lift > 35) climbedHere.add(game);
    if (g.x > bart(game) + 1300 && !climbedHere.has(game) && homeward(game).arrival < 0) return 'past';
    return time - final.time > final.longest! ? 'late' : null;
  },
  failures: {
    past: 'Du bist am Aufwind vorbei und zu tief für den Heimweg. Kreise ein, sobald das Steigen am stärksten ist.',
    low: `Du bist da, aber zu tief für eine sichere Landung. Flieg mit rund ${RESERVE} m Reserve los und unterwegs nicht zu schnell.`,
    ground: `Die Höhe hat nicht bis nach Hause gereicht. Steig unter der Wolke, bis die Karte etwa +${RESERVE} m zeigt. Drück danach nicht, denn Tempo kostet Höhe.`,
    late: `Die Sonne ist untergegangen, bevor du daheim warst. Flieg los, sobald die Karte etwa +${RESERVE} m zeigt.`,
  },
  coach: (game, action) => {
    const { glider: g, phase, circle } = game.state;
    const { arrival } = homeward(game);
    const missing = Math.max(10, tens(-arrival));
    const x = bart(game);
    const climbed = climbedHere.has(game);
    if (phase === 'circling') {
      if (Math.abs(circle!.cx - x) > 500) return `Hier steigt nichts. Flieg weiter (→) ${circle!.cx < x ? 'bis unter die Wolke' : 'zum Platz'}`;
      if (arrival > PLENTY) return 'Längst hoch genug! Jeder weitere Kreis kostet nur Zeit. Flieg weiter (→)';
      if (arrival >= RESERVE) return `${RESERVE} m Reserve sind da: Flieg weiter (→), ab nach Hause`;
      if (climbed && Math.max(...circle!.samples.map(Number)) <= 0) return arrival >= 0 ? 'Der Aufwind ist vorbei. Flieg weiter (→), bevor du wieder sinkst' : `Der Aufwind ist vorbei, und es fehlen noch ${missing} m`;
      return arrival >= 0 ? `Es reicht, aber knapp. Beim höchsten Ton ${action}, bis +${RESERVE} m da sind` : circling(game, action)!;
    }
    if (g.x < x + 250 && arrival < SAFE && g.lift > 35) return `Es steigt! ${action}: einkreisen`;
    if (g.x < x && arrival < SAFE) return `Bis nach Hause fehlen ${missing} m. Hol sie dir unter der Wolke voraus`;
    if (!climbed && arrival < 0) return 'Du bist schon durch den Aufwind hindurch';
    const { bestSpeed } = TUNING.flight;
    if (g.speed > bestSpeed * 1.2) return 'Zu schnell, das kostet Höhe. Lass die Nase in Ruhe';
    if (g.speed < bestSpeed * 0.82) return 'Zu langsam gleitest du auch nicht weiter. Lass die Nase in Ruhe';
    if (arrival < 0) return `Zu früh los: Es fehlen ${missing} m, und bis zum Platz steigt nichts mehr`;
    return arrival < SAFE ? 'Das wird knapp! Ganz ruhig geradeaus, jeder Meter zählt' : 'Es reicht! Lass die Nase in Ruhe, so gleitest du am weitesten';
  },
  pilot: (game) => {
    const s = game.state;
    let last = 0;
    return (): Controls => {
      const g = s.glider;
      const c = { ...NO_CONTROLS };
      if (s.phase === 'flying') {
        c.action = g.lift > 60 && g.lift < last && homeward(game).arrival < RESERVE;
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
