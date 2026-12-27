import { cloudBase } from '../src/air/day';
import type { Plane } from '../src/config/planes';
import type { Region } from '../src/config/regions';
import { CALM, type Rules } from '../src/config/rules';
import { TUNING } from '../src/config/tuning';
import { Game } from '../src/core/game';
import type { Circle, Controls } from '../src/core/state';
import { wantedFlap } from '../src/flight/flaps';
import { arrivalHeight } from '../src/flight/flight';
import { missingHeight } from '../src/flight/approach';
import { performanceOf } from '../src/flight/polar';
import { releaseQuality } from '../src/flight/launch';
import type { WeatherKind } from '../src/air/weather';
import { streetAt } from '../src/air/streets';
import { cloudsBetween } from '../src/air/clouds';
import { switching } from '../src/flight/lane';
import { ridgeAt } from '../src/world/ridges';

export interface BotOptions {
  /** Zentriert nach dem stärksten Ton des letzten Kreises */
  centres: boolean;
  /** Dreht auch bei schwachem Steigen ein */
  minLift: number;
  /** Landet, sobald der nächste Platz sonst nicht mehr sicher ist */
  lands: boolean;
  /** Drückt bei trägem Vario entsprechend früher */
  leads?: boolean;
  /** Steigt bis in die Wolke, solange es dort noch lohnt */
  clouds?: boolean;
  /** Fliegt in der Luft ohne Ersatzbärte und Rettung, für Vergleiche mit früheren Flügen */
  plain?: boolean;
  /** Wechselt in die Wolkenreihe, die besser aussieht: nur nach Größe und Zerfall der Wolken */
  chooses?: boolean;
  /** Fliegt von Anfang an in der hinteren Reihe, ohne je zu wählen: zum Vergleich */
  rear?: boolean;
  /** Stellt den Kreis eng oder weit, je nachdem, wie stark es steigt */
  widens?: boolean;
  /** Dreht um, wenn es nach dem Eindrehen nachlässt */
  turns?: boolean;
  /** Stellt die Wölbklappe passend zum Tempo */
  flaps?: boolean;
}

export const SKILLED: BotOptions = { centres: true, minLift: 50, lands: true, leads: true };

/** Wie viel die Wolken einer Reihe versprechen: die beste in Reichweite, nahe zählt mehr. */
function promise(game: Game, lane: number): number {
  const { seed, time, hour, glider: g } = game.state;
  let best = 0;
  for (const c of cloudsBetween(game.air, seed, time, hour, g.x + LOOK.from, g.x + LOOK.to, lane, false)) {
    if (c.fray > 0.2) continue;
    best = Math.max(best, (c.w - LOOK.small) * c.alpha * (1 - (c.x - g.x) / LOOK.fade));
  }
  return best;
}
/**
 * Worauf der wählende Testpilot achtet. `pick`: Mit zwei Reihen kurbelt er oben nicht mehr in jedem
 * schwachen Bart, sondern erst ab so viel mehr Steigen.
 */
const LOOK = { from: 200, to: 6000, small: 150, fade: 12000, ratio: 1.2, extra: 25, pick: 35, lull: 20, wait: 3 };

/** Ab diesem mittleren Steigen kreist der Testpilot eng. Weit nur, wo es schwach und rundum gleich steigt. */
const WIDTH = { tight: 60, wide: 25, even: 25 };

/** So lange nach dem Eindrehen hört der Testpilot hin, und so stark muss es nachgelassen haben. */
const TURN = { after: 1.2, drop: 14 };

/** Ein Testpilot. Nutzt nur, was auch ein Spieler sieht und hört. */
export function createPilot(game: Game, opts: BotOptions = SKILLED): () => Controls {
  const s = game.state;
  let lastLift = 0;
  let ignoreUntil = 0;
  let chooseAt = 0;
  /** Wie es beim Eindrehen klang, und ob dieser Kreis schon gewendet wurde */
  let heard: { circle: object; reading: number; turned: boolean } | null = null;
  const lead = opts.leads ? Math.atan((2 * Math.PI * TUNING.lag.seconds) / TUNING.circle.period) : 0;
  const atBest = (circle: Circle, reading: number, top: number, low: number) => {
    if (!game.rules.lag) return reading > top - (top - low) * 0.08;
    // Im Takt der letzten Runde: am Ort des höchsten Tons, oder früher, wer das Nachhinken kennt.
    const best = ((circle.samples.indexOf(top) + 0.5) / circle.samples.length) * 2 * Math.PI - lead;
    return Math.cos(circle.angle - best) > 0.98;
  };
  return () => {
    const g = s.glider;
    const c: Controls = { stick: 0, brakes: false, action: false, exit: false };
    if (s.phase === 'launch') {
      c.action = releaseQuality(s.launchAngle) > 0.9;
    } else if (s.phase === 'flying') {
      const base = cloudBase(s.hour, game.world.regionAt(s.glider.x));
      const ground = game.world.heightAt(g.x);
      const low = g.alt - ground < 350;
      const falling = g.lift < lastLift;
      const peaks = game.world.regionAt(s.glider.x).ridge.peaks;
      // Im Gebirge zählt, ob man über den nächsten Gipfel kommt.
      const short = peaks ? missingHeight(g, game.world, 2600, 110) : 0;
      const ridge = peaks ? null : ridgeAt(game.world, g.x + 900);
      const street = s.weather !== 'blue' && streetAt(game.world, g.x) && g.alt > base * 0.6;
      if (!ridge && !street && g.lift > (opts.minLift + (opts.chooses && game.rules.lanes && g.alt > base * 0.5 ? LOOK.pick : 0)) * (low ? 0.6 : 1) && falling && g.alt < base - 300 && s.time > ignoreUntil) {
        c.action = true;
      } else if (short > 0 && g.lift > 45 && s.time > ignoreUntil) {
        c.action = true;
      } else {
        const next = game.world.nextAirfield(g.x);
        const after = game.world.airfield(next.index + 1);
        // Es zählt die Höhe am Platz, nicht die im Augenblick. Sonst kommt der Entschluss zu landen erst über der Bahn.
        const canSkip = s.hour < 18.3 && arrivalHeight(g, Math.max(0, next.x - g.x), ground) > 420;
        const reachable = arrivalHeight(g, after.x - g.x, 30) > 60;
        const distance = next.x - g.x;
        if (opts.lands && next.index > 0 && !canSkip && !reachable && distance < (g.alt - 30) * 2.4) c.brakes = true;
        if (ridge) {
          if (g.alt - game.world.heightAt(g.x + 450) < 130) c.stick = 1;
        } else if (g.alt - ground < 45 || (short > 0 && g.lift > 20)) c.stick = 1;
        // Wer hoch ist, setzt die Höhe in Tempo um.
        else if (!c.brakes && g.alt > base * 0.6) c.stick = -0.5 * Math.min(1, (g.alt / base - 0.6) / 0.3);
      }
      // Wer nicht gerade steigt oder landet, schaut, wo es als Nächstes besser aussieht.
      if (opts.chooses && game.rules.lanes && !c.action && !c.brakes && !switching(g) && s.time > chooseAt && g.lift < LOOK.lull && g.alt - ground > 300) {
        const here = promise(game, g.lane ?? 0);
        const there = promise(game, 1 - (g.lane ?? 0));
        if (there > here * LOOK.ratio + LOOK.extra) {
          c.side = true;
          chooseAt = s.time + LOOK.wait;
        }
      }
      if (opts.rear && game.rules.lanes && !(g.laneTarget ?? 0) && g.alt - ground > 300) c.side = true;
      // Wer das Schütteln spürt, lässt nach.
      if (game.rules.stall && c.stick > 0 && g.speed < performanceOf(g).bestSpeed * TUNING.stall.ratio) c.stick = 0;
      lastLift = g.lift;
    } else if (s.phase === 'circling') {
      const circle = s.circle!;
      if (opts.turns && game.rules.turns) {
        if (heard?.circle !== circle) heard = { circle, reading: g.reading, turned: false };
        if (!heard.turned && circle.time > TURN.after) {
          heard.turned = true;
          if (g.reading < heard.reading - TURN.drop) c.side = true;
        }
      }
      const known = circle.samples.filter((v): v is number => v !== null);
      const avg = known.reduce((a, b) => a + b, 0) / Math.max(1, known.length);
      const over = game.world.regionAt(s.glider.x).ridge.peaks && g.lift < 90 && game.world.surfaceAt(g.x) === 'ridge' && missingHeight(g, game.world, 2600, 170) < 0;
      if (circle.time > 2.2) {
        if (opts.widens && game.rules.widths) {
          const even = Math.max(...known) - Math.min(...known) < WIDTH.even;
          const want = avg > WIDTH.tight ? -1 : avg < WIDTH.wide && even ? 1 : 0;
          const now = circle.width ?? 0;
          if (want !== now) c.nudge = want < now ? -1 : 1;
        }
        const loudest = Math.max(...known);
        const low = Math.min(...known);
        if (opts.centres && loudest - low > 25 && atBest(circle, g.reading, loudest, low)) c.action = true;
        const top = cloudBase(s.hour, game.world.regionAt(s.glider.x)) - 110;
        if ((opts.clouds ? g.alt > top && avg < 45 : g.alt > top) || (over && avg < 45) || (avg < 15 && circle.time > (opts.centres ? 5 : 2.2))) {
          c.exit = true;
          // Mit einer Verstellung im selben Schritt ginge es nicht hinaus.
          delete c.nudge;
          ignoreUntil = s.time + 2.2;
        }
      }
    }
    if (opts.flaps && game.rules.flaps && g.plane?.flaps && (g.flap ?? 0) !== wantedFlap(g, s.phase === 'circling')) c.flap = true;
    return c;
  };
}

/** Fliegt eine Runde zu Ende. */
export function flyBot(seed: number, opts: BotOptions, weather?: WeatherKind, dt = 1 / 60, rules: Rules = CALM, region?: Region, plane?: Plane, wet = false) {
  const game = new Game(seed, weather, rules, region, plane, wet);
  const s = game.state;
  const pilot = createPilot(game, opts);
  game.air.plain = !!opts.plain;
  const stats = { circles: 0, circleTime: 0 };
  game.events.on('circleStart', () => stats.circles++);
  game.start();
  for (let i = 0; i < 600 / dt && s.phase !== 'finished'; i++) {
    if (s.phase === 'circling') stats.circleTime += dt;
    game.step(pilot(), dt);
  }
  return { game, result: s.result, time: s.time, ...stats };
}

/** Zum Ansehen im Browser: spult mit dem Testpiloten vor, bis die Bedingung gilt. */
export function fastForward(game: Game, until: (game: Game) => boolean, seconds = 300): string {
  const pilot = createPilot(game);
  for (let i = 0; i < seconds * 120 && game.state.phase !== 'finished' && !until(game); i++) game.step(pilot());
  const { phase, hour, glider } = game.state;
  return `${phase} ${hour.toFixed(2)} Uhr, x ${Math.round(glider.x)}, Höhe ${Math.round(glider.alt)}`;
}
