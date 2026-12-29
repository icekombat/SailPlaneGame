import { hourAt } from '../air/day';
import { SAMPLE_COUNT } from '../circling/circling';
import type { Game } from '../core/game';
import { lerp } from '../core/math';
import type { Circle, Phase } from '../core/state';
import type { Pose, Score } from './protocol';

/** So oft je Sekunde schickt jeder seine Lage. */
export const POSES_PER_SECOND = 6;
/** Andere sieht man um so viel später. Dafür fehlt zwischen zwei Meldungen fast nie eine Lage. */
export const DELAY = 0.45;
/** Nach so langer Stille verblasst ein Mitflieger. */
const SILENT = 2;

const PHASES: readonly Phase[] = ['ready', 'launch', 'flying', 'circling', 'rollout', 'finished'];
const TURN = 2 * Math.PI;
const round = (v: number, per: number) => Math.round(v * per) / per;
const bend = (a: number, b: number, t: number) => a + (b - a - TURN * Math.round((b - a) / TURN)) * t;

/** Lage des eigenen Flugzeugs, so wie `Remote` sie wieder liest. */
export function poseOf({ state: { time, phase, glider: g, circle: c, launchAngle } }: Game): Pose {
  const pose = [
    round(time, 100), PHASES.indexOf(phase), round(g.x, 10), round(g.alt, 10), round(g.speed, 10), round(g.heading, 100), round(g.pitch, 100), round(g.bank, 100),
    round(g.reading, 10), round(g.lift, 10), round(g.brakes, 10), round(g.lane ?? 0, 100), round(launchAngle, 100), g.flap ?? 0,
  ];
  if (c) pose.push(round(c.cx, 10), round(c.cz, 10), round(c.angle, 100), round(c.time, 10), round(c.radius ?? 0, 10), round(c.turn ?? 1, 10), c.width ?? 0);
  return pose;
}
const PLAIN = 14;
const CIRCLING = 21;

/** Passt die Zahlenreihe zu dem, was `poseOf` schreibt? Der Server prüft nur, dass es Zahlen sind. */
const fits = (p: Pose) => (p.length === PLAIN || p.length === CIRCLING) && p[1] in PHASES && p[0] >= 0 && Math.abs(p[2]) < 1e7 && Math.abs(p[3]) < 1e5;

/**
 * Ein Mitspieler. Sein Spiel wird hier nicht gerechnet, sondern nach seinen Meldungen gestellt.
 * Bild, Balken, Tafel und Zuschauen merken davon nichts.
 */
export class Remote {
  private poses: Pose[] = [];
  private heardAt = 0;
  private time = 0;

  constructor(readonly game: Game) {}

  receive(pose: Pose): void {
    if (!fits(pose)) return;
    const last = this.poses.at(-1);
    // Über eine Leitung kommt alles der Reihe nach, nach einem Neuverbinden aber vielleicht doppelt.
    if (last && pose[0] <= last[0]) return;
    this.poses.push(pose);
    this.heardAt = this.time;
  }

  /** Stellt das Spiel auf den Augenblick kurz vor `time`, der gemeinsamen Zeit des Rennens. */
  advance(time: number): void {
    this.time = time;
    const s = this.game.state;
    if (s.phase === 'finished') return;
    const at = time - DELAY;
    while (this.poses.length > 1 && this.poses[1][0] <= at) this.poses.shift();
    const [a, b = a] = this.poses;
    if (!a || a[0] > at + 1) return;
    const t = b === a ? 0 : Math.min(1, Math.max(0, (at - a[0]) / (b[0] - a[0])));
    const mix = (i: number) => lerp(a[i], b[i], t);
    Object.assign(s.glider, {
      x: mix(2), alt: mix(3), speed: mix(4), heading: bend(a[5], b[5], t), pitch: mix(6), bank: mix(7), reading: mix(8), vario: mix(8), lift: mix(9), brakes: mix(10), lane: mix(11), flap: a[13],
    });
    s.launchAngle = mix(12);
    s.time = Math.max(0, at);
    s.hour = hourAt(s.time);
    s.maxAlt = Math.max(s.maxAlt, s.glider.alt);
    s.circle = this.circle(a, b, t);
    const phase = PHASES[a[1]];
    if (phase !== s.phase) {
      s.phase = phase;
      s.phaseTime = 0;
    }
  }

  private circle(a: Pose, b: Pose, t: number): Circle | null {
    if (a.length !== CIRCLING) return null;
    const both = b.length === CIRCLING;
    const mix = (i: number) => (both ? lerp(a[i], b[i], t) : a[i]);
    const [cx, cz] = [mix(14), mix(15)];
    const samples = this.game.state.circle?.samples ?? new Array(SAMPLE_COUNT).fill(null);
    return { cx, cz, targetX: cx, targetZ: cz, angle: both ? bend(a[16], b[16], t) : a[16], cooldown: 0, time: mix(17), samples, radius: a[18] || undefined, turn: mix(19), width: a[20] as -1 | 0 | 1 };
  }

  /** Wertung vom Server, oder `null`, wenn er ohne Wertung ausgeschieden ist. */
  settle(score: Score | null): void {
    const s = this.game.state;
    if (score) s.result = { multiplier: 1, bonus: 0, hour: s.hour, airfields: 0, maxAlt: s.maxAlt, ...score };
    else s.phase = 'finished';
  }

  /** 1 = gut zu sehen, 0 = seit einer Weile nichts gehört */
  get presence(): number {
    if (this.game.state.result || this.game.state.phase === 'finished') return 1;
    return Math.min(1, Math.max(0, 1 - (this.time - this.heardAt - SILENT) / 2));
  }
}
