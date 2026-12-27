import type { Game } from '../src/core/game';
import type { Controls } from '../src/core/state';
import { landingWindow, missingHeight } from '../src/flight/approach';
import { arrivalHeight } from '../src/flight/flight';
import { createPilot, SKILLED, type BotOptions } from './bot';
import type { Level } from '../src/config/levels';
import { weatherOn } from '../src/tour/forecast';
import { legsBefore, STAGES, type StageId } from '../src/tour/stages';
import { canFly, isDone, land, newTrip, nextMorning, pass, position, takeOff, tripGame, type LandingReport, type Trip } from '../src/tour/trip';

/** Der Testpilot auf Reisen: Er landet nicht irgendwann, sondern an seinem Ziel. */
export function createTraveller(game: Game, target: number, opts: BotOptions = SKILLED): () => Controls {
  const pilot = createPilot(game, opts);
  const { world, state: s } = game;
  const field = world.airfield(target);
  return () => {
    const c = pilot();
    if (s.phase !== 'flying') return c;
    const g = s.glider;
    const next = world.nextAirfield(g.x).index;
    if (next === 0) c.brakes = false;
    const distance = field.x - field.halfLength - g.x;
    if (distance > 0) {
      // Endanflug: Wer sicher ankommt, kreist nicht mehr.
      const blocked = missingHeight(g, world, Math.min(distance, 9000), 60) > 0;
      if (!blocked && arrivalHeight(g, distance, world.heightAt(field.x)) > 160) c.action = false;
    }
    if (next >= target) {
      c.brakes = landingWindow(g, world) === 'now';
      if (c.brakes && c.stick < 0) c.stick = 0;
    }
    return c;
  };
}

/** Fliegt eine ganze Reise, so weit jeder Tag trägt. `way` nennt die anderen Wege, `waits` entscheidet, ob gewartet wird. */
export function travel(seed: number, level: Level = 'easy', opts: BotOptions = SKILLED, waits: (trip: Trip) => boolean = waitsForWeather, limit = 80, way?: StageId[]) {
  let trip = newTrip(seed, level);
  if (way) trip = { ...trip, way };
  const flights: Array<LandingReport & { day: number; from: number }> = [];
  while (!isDone(trip) && flights.length < limit) {
    if (!canFly(trip) || waits(trip)) {
      trip = nextMorning(trip);
      continue;
    }
    const game = tripGame(trip);
    const pilot = createTraveller(game, legsBefore(STAGES.length) - position(trip), opts);
    let flying = takeOff(trip);
    game.events.on('airfieldPassed', ({ count }) => (flying = pass(flying, count, game.state.hour).trip));
    game.start(trip.time);
    for (let i = 0; i < 60 * 600 && game.state.phase !== 'finished'; i++) game.step(pilot(), 1 / 60);
    const landed = land(flying, game, game.state.result!);
    flights.push({ ...landed.report, day: trip.day, from: trip.field });
    trip = landed.trip;
  }
  return { trip, flights };
}

/** Morgens an schwachen Tagen warten, spät am Tag nur weiterfliegen, wenn es morgen schlechter wird. */
export const waitsForWeather = ({ seed, day, time }: Trip) =>
  time === 0 ? weatherOn(seed, day).strength === 'weak' : time > 5 * 26 && weatherOn(seed, day + 1).strength !== 'weak';
