import type { Air } from '../air/air';
import { cloudBase, hourAt } from '../air/day';
import type { WeatherKind } from '../air/weather';
import type { Region } from '../config/regions';
import { CALM, type Rules } from '../config/rules';
import { TUNING } from '../config/tuning';
import { Game } from '../core/game';
import { approach, clamp } from '../core/math';
import { NO_CONTROLS } from '../core/state';
import type { World } from '../world/world';
import { GLIDE, planSize, type FlightPlan } from './condense';

/** Lage des Geists, passend zur Aufzeichnung in meta/ghost.ts */
export interface Pose {
  x: number;
  alt: number;
  heading: number;
  pitch: number;
  bank: number;
}

const { radius: RADIUS, period: PERIOD } = TUNING.circle;
/** Geschwindigkeit im Kreis, damit Ein- und Ausleiten nicht ruckt */
const ROUND = (2 * Math.PI * RADIUS) / PERIOD;
/** Abstand zum Boden, dazu der weiche Übergang */
const CLEARANCE = 110;
const BLEND = 90;
/** So steil hebt der Geist sich vor einem Berg und sinkt dahinter. */
const RISE = 0.1;
const FALL = 0.16;
/** Zur Landung geht es mit Bremsklappen steiler hinab. */
const BRAKES = 0.34;
const STEEPEST = 0.16;
const DOLPHIN = 0.07;
const FASTEST_CLIMB = 120;
const SHORTEST_GLIDE = 1500;
/** Kurz vor Sonnenuntergang muss er unten sein. */
const LATEST = (20 - TUNING.day.startHour) * TUNING.day.secondsPerHour;
const APPROACH = 1300;
/** Zwischen den Gipfeln kommt niemand so schnell voran wie im Flachland. */
const MOUNTAIN_PACE = 0.8;
const GRID = 50;

type Motion = (t: number) => { x: number; alt: number; angle: number | null };
interface Piece { from: number; seconds: number; at: Motion }

/** Weg der Länge `way` in `seconds`, der mit `start` und `end` als Geschwindigkeit weich beginnt und endet. */
function eased(way: number, seconds: number, start: number, end: number): (t: number) => number {
  const ramp = Math.min(1.3, seconds / 3);
  const cruise = (way - ((start + end) * ramp) / 2) / (seconds - ramp);
  // Integral der weichen Rampe von 0 auf 1
  const swell = (t: number) => {
    const u = clamp(t / ramp, 0, 1);
    return ramp * (u ** 3 - u ** 4 / 2);
  };
  return (t) => cruise * t + (start - cruise) * (Math.min(t, ramp) - swell(t)) + (end - cruise) * swell(t - seconds + ramp);
}

/** Der größere Wert, ohne Knick, wo beide sich kreuzen. */
const above = (a: number, b: number) => Math.max(a, b) + Math.max(0, BLEND - Math.abs(a - b)) ** 2 / (4 * BLEND);

/** Niedrigste sichere Höhe zwischen zwei Orten: über dem Gelände und nirgends steiler als `rise`. */
function floorBetween(world: World, from: number, to: number, rise = RISE, fall = FALL): (x: number) => number {
  const start = from - 600;
  const n = Math.ceil((to + 600 - start) / GRID) + 1;
  const low = Array.from({ length: n }, (_, i) => world.heightAt(start + i * GRID) + CLEARANCE);
  for (let i = 1; i < n; i++) low[i] = Math.max(low[i], low[i - 1] - fall * GRID);
  for (let i = n - 2; i >= 0; i--) low[i] = Math.max(low[i], low[i + 1] - rise * GRID);
  const smooth = low.map((_, i) => {
    let sum = 0;
    for (let k = -8; k <= 8; k++) sum += low[clamp(i + k, 0, n - 1)];
    return sum / 17;
  });
  return (x) => {
    const at = clamp((x - start) / GRID, 0, n - 1.001);
    const i = Math.floor(at);
    return smooth[i] + (smooth[i + 1] - smooth[i]) * (at - i);
  };
}

/** Kreist der Geist in der Nähe eines echten Barts, dann auch genau dort. */
function thermalNear(air: Air, x: number, from: number, time: number, alt: number): number {
  let best = x;
  let score = 0;
  for (const thermal of air.thermalsBetween(x - 1300, x + 1300)) {
    const at = air.core(thermal, time, alt).x;
    const value = air.stage(thermal, time).lift * thermal.strength - Math.abs(at - x) * 0.05;
    if (at > from && Math.abs(at - x) <= 1300 && air.stage(thermal, time).lift > 0.3 && value > score) [best, score] = [at, value];
  }
  return best;
}

/** Nächste Stelle bei `x`, auf der man landen kann, am liebsten ein Flugplatz. */
function landingNear(world: World, x: number, from: number): number {
  const fits = (at: number, field: boolean) => {
    if (at < from) return false;
    for (let d = -300; d <= 300; d += 150) {
      const surface = world.surfaceAt(at + d);
      if (surface !== 'airfield' && (field || surface !== 'field')) return false;
    }
    for (let d = 100; d <= APPROACH; d += 100) if (Math.abs(world.heightAt(at - d) - world.heightAt(at)) > 50) return false;
    const start = at - APPROACH;
    return floorBetween(world, start - 5000, start, RISE, BRAKES)(start) - world.heightAt(start) < 2 * CLEARANCE;
  };
  const target = Math.max(x, from);
  for (const [reach, field] of [[2000, true], [14000, false]] as const) {
    for (let d = 0; d <= reach; d += 100) for (const at of [target + d, target - d]) if (fits(at, field)) return at;
  }
  let index = world.nextAirfield(target).index;
  while (world.airfield(index).x < target) index++;
  return world.airfield(index).x;
}

export interface Replay {
  /** Eine Lage je 1/`perSecond` Sekunde ab Spielzeit 0 */
  poses: Pose[];
  seconds: number;
  /** Ort der Landung */
  x: number;
}

/**
 * Bringt den verdichteten Flug auf eine Spielstrecke: Start an der Winde wie der Spieler, dann Gleiten und
 * Kreisen nach Plan. Das Gelände hat Vorrang vor den echten Höhen, steigen muss der Geist im Kreis.
 */
export function replay(plan: FlightPlan, perSecond: number, seed: number, weather: WeatherKind, region: Region, rules: Rules = CALM): Replay {
  const pace = region.ridge.peaks?.wave ? MOUNTAIN_PACE : 1;
  const goal = planSize(plan).metres * pace;
  const attempt = (part: number, stretch: number) => fly(plan, perSecond, part, pace * stretch, seed, weather, region, rules);
  let best = attempt(1, 1);
  // Umwege über hohe Berge kosten Zeit. Notfalls wird der Flug etwas kürzer.
  let part = 1;
  while (best.seconds > LATEST && part > 0.5) best = attempt((part -= 0.06), 1);
  // Landen geht nicht überall. Etwas andere Gleitstrecken bringen ihn trotzdem ungefähr ans Ziel.
  const off = (r: Replay) => Math.abs(r.x - goal * part);
  for (const stretch of [0.96, 1.04, 0.92, 0.88, 1.1, 0.82, 0.74]) {
    if (off(best) < 1500) break;
    const other = attempt(part, stretch);
    if (other.seconds <= LATEST && off(other) < off(best)) best = other;
  }
  return best;
}

/** `part` kürzt den ganzen Flug, `pace` nur die Strecken. */
function fly(plan: FlightPlan, perSecond: number, part: number, pace: number, seed: number, weather: WeatherKind, region: Region, rules: Rules): Replay {
  const game = new Game(seed, weather, rules, region);
  const { air, world, state } = game;
  const { glider } = state;
  const poses: Pose[] = [];
  const note = () => poses.push({ x: glider.x, alt: glider.alt, heading: 0, pitch: glider.pitch, bank: 0 });
  note();
  game.start();
  let speed = 0;
  while (state.launchAngle < Math.PI / 2) {
    const before = glider.x;
    game.step(NO_CONTROLS);
    speed = (glider.x - before) / TUNING.step;
    if (state.time * perSecond >= poses.length - 1e-6) note();
  }

  const pieces: Piece[] = [];
  let { time } = state;
  let { x, alt } = glider;
  let planned = x;
  const reach = part * pace;
  const add = (seconds: number, at: Motion) => {
    pieces.push({ from: time, seconds, at });
    time += seconds;
  };
  const ceiling = () => 0.95 * cloudBase(hourAt(time), region);
  /** Höhe im Spiel: Meter bleiben Meter, solange der Flug unter die Wolken passt. */
  const inGame = (height: number) => region.plain + height * Math.min(1, (ceiling() - region.plain) / plan.top);

  const glideTo = (to: number, height: number, seconds: number, floor: (x: number) => number, end = ROUND) => {
    const way = to - x;
    // Auf den Rampen am Anfang und Ende ist er langsamer.
    const slack = 1.3 * Math.max(0, 1 - (speed + end) / 2 / GLIDE.max);
    const time = clamp(seconds, way / GLIDE.max + slack, way / GLIDE.min);
    const [startX, startAlt] = [x, alt];
    const along = eased(way, time, speed, end);
    const climb = eased(height - alt, time, 0, 0);
    add(time, (t) => {
      const at = startX + along(t);
      return { x: at, alt: above(startAlt + climb(t), floor(at)), angle: null };
    });
    [x, alt, speed] = [to, height, end];
  };
  const circleTo = (height: number, seconds: number) => {
    const turns = Math.max(2, Math.round(seconds / PERIOD), Math.ceil((height - alt) / FASTEST_CLIMB / PERIOD));
    const [centre, startAlt] = [x, alt];
    const climb = eased(height - alt, turns * PERIOD, 0, 0);
    add(turns * PERIOD, (t) => {
      const angle = (2 * Math.PI * t) / PERIOD;
      return { x: centre + RADIUS * Math.sin(angle), alt: startAlt + climb(t), angle: angle % (2 * Math.PI) };
    });
    [alt, speed] = [height, ROUND];
  };

  plan.legs.forEach((leg, i) => {
    planned += leg.way * reach;
    const next = planned + (plan.legs[i + 1]?.way ?? plan.final.way) * reach;
    const nearest = x + SHORTEST_GLIDE;
    let to = Math.max(planned, nearest);
    const seconds = leg.glide * part;
    if (leg.circle) to = thermalNear(air, to, nearest, time + seconds, alt);
    // Nach dem Start reicht die Höhe vielleicht nicht für einen sanften Anstieg vor dem ersten Berg.
    let floor = floorBetween(world, x, to);
    for (let rise = RISE; floor(x) + BLEND > alt && rise < 2; rise *= 1.3) floor = floorBetween(world, x, to, rise);
    const way = to - x;
    const lowest = Math.max(floor(to) + BLEND, alt - STEEPEST * way);
    // So hoch muss er hier weg, um über alles bis zum nächsten Halt zu kommen.
    const needed = floorBetween(world, to, Math.max(next, to + SHORTEST_GLIDE) + 1400)(to) + BLEND;
    const high = Math.min(inGame(leg.high), ceiling());
    if (leg.circle) {
      const low = Math.max(lowest, Math.min(alt, inGame(leg.low)));
      glideTo(to, low, seconds, floor);
      circleTo(Math.max(needed, high, low + 150), leg.circle * part);
    } else {
      const level = Math.max(lowest, Math.min(high, alt + DOLPHIN * way));
      glideTo(to, level, seconds, floor);
      if (needed > level) circleTo(needed, 0);
    }
  });

  planned += plan.final.way * reach;
  const touch = landingNear(world, planned, x + APPROACH + Math.max(SHORTEST_GLIDE, (alt - region.plain) / 0.24));
  const base = touch - APPROACH;
  let floor = floorBetween(world, x, base, RISE, BRAKES);
  for (let rise = RISE; floor(x) + BLEND > alt && rise < 2; rise *= 1.3) floor = floorBetween(world, x, base, rise, BRAKES);
  const cruise = TUNING.flight.bestSpeed;
  glideTo(base, floor(base) + BLEND, plan.final.glide * part, floor, cruise);
  // Anflug und Ausrollen folgen dem Boden.
  const slow = cruise * 0.55;
  const down = APPROACH / ((cruise + slow) / 2);
  const along = eased(APPROACH, down, cruise, slow);
  const height = alt - world.heightAt(base);
  const sink = eased(-height, down, 0, -20);
  add(down, (t) => {
    const at = base + along(t);
    return { x: at, alt: world.heightAt(at) + Math.max(0, height + sink(t)), angle: null };
  });
  add(TUNING.landing.rolloutTime, (t) => {
    const at = touch + (slow / 2.4) * (1 - Math.exp(-2.4 * t));
    return { x: at, alt: world.heightAt(at), angle: null };
  });

  sample(poses, pieces, perSecond);
  return { poses, seconds: poses.length / perSecond, x: poses[poses.length - 1].x };
}

/** Tastet die Bahn im Zeitraster ab. Neigung und Schräglage folgen träge wie beim Flugzeug des Spielers. */
function sample(poses: Pose[], pieces: Piece[], perSecond: number): void {
  const dt = 1 / perSecond;
  for (const piece of pieces) {
    while (poses.length * dt < piece.from + piece.seconds) {
      const { x, alt, angle } = piece.at(poses.length * dt - piece.from);
      const last = poses[poses.length - 1];
      const flat = angle === null ? clamp(Math.atan2(alt - last.alt, Math.max(1, x - last.x)), -0.35, 0.35) : 0;
      poses.push({
        x,
        alt,
        heading: angle ?? 0,
        pitch: last.pitch + (flat - last.pitch) * approach(5, dt),
        bank: last.bank + ((angle === null ? 0 : 0.7) - last.bank) * approach(6, dt),
      });
    }
  }
}
