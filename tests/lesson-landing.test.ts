import { describe, expect, it } from 'vitest';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import type { Game } from '../src/core/game';
import { landing, landingPlan, type Cue } from '../src/school/landing';
import { judgeLesson, lessonGame, startLesson, verdict } from '../src/school/lessons';

type Keys = Partial<Controls>;

function fly(steer: (seconds: number, plan: ReturnType<typeof landingPlan>, game: Game) => Keys) {
  const game = lessonGame(landing);
  startLesson(landing, game);
  const cues = new Set<Cue>();
  const advice = new Set<string>();
  let outcome = null;
  while (!(outcome = judgeLesson(landing, game))) {
    const plan = landingPlan(game);
    cues.add(plan.cue);
    game.step({ ...NO_CONTROLS, ...steer(game.state.time - landing.time, plan, game) });
    expect(game.state.time - landing.time).toBeLessThan(60);
    const text = landing.coach(game, 'Leertaste');
    expect(text.length, text).toBeGreaterThan(10);
    expect(text.length, text).toBeLessThan(85);
    advice.add(text.split('!')[0]);
  }
  return { outcome, soft: game.state.result?.soft, seconds: game.state.time - landing.time, text: verdict(landing, outcome, game), cues, advice, game };
}

/** Klappen ab `brakes`, Nase hoch ab dieser Höhe */
const plain = (brakes: number, flare: number, letGo = false) =>
  fly((t, { height }) => ({ brakes: t >= brakes && !(letGo && height < flare), stick: t >= brakes && height < flare ? 1 : 0 }));

/** Sekunde, in der sich ohne Zutun dieser Rat zum ersten Mal zeigt */
function when(cue: Cue): number {
  let first = -1;
  fly((t, plan) => {
    if (first < 0 && plan.cue === cue) first = t;
    return {};
  });
  return first;
}

const open = when('now');
const close = when('hurry');

describe('Lektion Landen', () => {
  it('der Fluglehrer setzt weich im ersten Teil der Bahn auf', () => {
    const flight = fly((_, __, game) => landing.pilot!(game)());
    expect(flight.outcome).toBe('done');
    expect(flight.soft).toBe(true);
    expect(flight.text).toContain('Butterweich');
    const { from, to } = landingPlan(flight.game);
    expect(flight.game.state.glider.x).toBeGreaterThan(from + 200);
    expect(flight.game.state.glider.x).toBeLessThan((from + to) / 2 + 300);
    expect(flight.cues.has('short')).toBe(false);
  });

  it('wer nichts tut, fliegt über den Platz hinaus', () => {
    const flight = fly(() => ({}));
    expect(flight.outcome).toBe('past');
    expect(flight.text).toContain('früher');
  });

  it('das Fenster für die Klappen ist breit genug und kommt nicht zu plötzlich', () => {
    expect(open).toBeGreaterThan(5);
    expect(close - open).toBeGreaterThan(2.5);
    for (let t = open; t < close; t += 0.25) for (const flare of [40, 90, 140]) expect(plain(t, flare), `${t} ${flare}`).toMatchObject({ outcome: 'done', soft: true });
  });

  it('eine halbe Sekunde daneben geht noch, zwei Sekunden nicht mehr', () => {
    expect(plain(open - 0.5, 90).outcome).toBe('done');
    expect(plain(close + 0.5, 60).outcome).toBe('done');
    const early = plain(open - 2, 90);
    expect(early.outcome).toBe('ground');
    expect(early.text).toContain('später');
    expect(early.cues.has('short')).toBe(true);
    const late = plain(close + 2, 90);
    expect(late.outcome).toBe('past');
    expect(late.cues.has('late')).toBe(true);
  });

  it('ohne Abfangen wird es hart, aber es zählt', () => {
    for (const flare of [0, 10]) {
      const flight = plain(open + 1, flare);
      expect(flight).toMatchObject({ outcome: 'done', soft: false });
      expect(flight.text).toContain('gerumst');
    }
  });

  it('viel zu früh abgefangen: mit Klappen geht es gut, ohne schwebt man über die Bahn hinaus', () => {
    expect(plain(open + 0.5, 300).outcome).toBe('done');
    expect(plain(open + 2, 150, true).outcome).toBe('past');
  });

  it('mit der Nase nach unten auf die Bahn ist nicht geschafft', () => {
    const steep = fly((t) => ({ brakes: t > open + 1, stick: t > open + 1 ? -1 : 0 }));
    const dives = [6, 7, 8, 9].map((from) => fly((t) => ({ stick: t > from ? -1 : 0 })));
    expect(['low', 'ground']).toContain(steep.outcome);
    expect(dives.map((d) => d.outcome)).toContain('low');
    for (const { outcome, text } of dives) {
      expect(outcome).not.toBe('done');
      if (outcome === 'low') expect(text).toContain('schnell');
    }
  });

  it('der Rat bemerkt falsches Drücken und Ziehen, lobt es nicht und stört sonst nicht', () => {
    const pushed = fly((t) => ({ brakes: t > open + 1, stick: t > open + 1 ? -1 : 0 }));
    expect(pushed.advice).toContain('Zu schnell');
    expect(fly((t) => ({ stick: t > 1 && t < 4 ? 1 : 0 })).advice).toContain('Zu langsam');
    const clean = plain(open + 1, 90).advice;
    expect(clean).not.toContain('Zu schnell');
    expect(clean).not.toContain('Zu langsam');
  });

  it('wer dem Rat grob und verspätet folgt, landet weich', () => {
    for (const delay of [0.3, 0.5, 0.7]) {
      const seen: Array<{ t: number; cue: Cue }> = [];
      const flight = fly((t, { cue }) => {
        seen.push({ t, cue });
        const old = seen.filter((s) => s.t <= t - delay).at(-1)?.cue ?? 'wait';
        return { brakes: old !== 'wait' && old !== 'short', stick: old === 'flare' ? 1 : 0 };
      });
      expect(flight, `${delay}`).toMatchObject({ outcome: 'done', soft: true });
    }
  });

  it('zu frühe Klappen lassen sich retten, wenn man auf den Rat hört', () => {
    let seen = false;
    const flight = fly((t, { cue, height }, game) => {
      seen ||= cue === 'short';
      const again = cue === 'now' || cue === 'hurry' || (game.state.glider.brakes > 0.3 && cue !== 'short');
      return { brakes: (!seen && t > open - 1.5) || (seen && again), stick: height < 90 ? 1 : 0 };
    });
    expect(seen).toBe(true);
    expect(flight.outcome).toBe('done');
  });

  it('Kreisen führt nicht zum Ziel und endet sicher', () => {
    const flight = fly((t) => ({ action: t > 1 && t < 1.02 }));
    expect(flight.outcome).toBe('late');
    expect(flight.text).toContain('kreist');
  });

  it('die ganze Zeit ziehen, drücken oder bremsen endet immer mit einem passenden Text', () => {
    for (const keys of [{ stick: 1 }, { stick: -1 }, { brakes: true }, { brakes: true, stick: 1 }, { brakes: true, stick: -1 }]) {
      const flight = fly(() => keys);
      expect(flight.outcome, JSON.stringify(keys)).toBe(keys.stick === 1 && !keys.brakes ? 'past' : 'ground');
    }
  });
});
