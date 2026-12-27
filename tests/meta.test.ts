import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WeatherKind } from '../src/air/weather';
import { weatherFor } from '../src/air/weather';
import { LEVEL_IDS, LEVELS, type Aids, type Level } from '../src/config/levels';
import type { TapQuality } from '../src/core/events';
import { Game } from '../src/core/game';
import type { RunResult } from '../src/core/state';
import { BADGES, BadgeWatcher, type BadgeId } from '../src/meta/badges';
import { dailySeed, dayKey, dayLabel, dayStreak } from '../src/meta/daily';
import { bestAnywhere, load, loadBadges, loadBest, loadDaily, loadLevel, loadWish, save, saveBadge, saveBest, saveDaily, saveLevel, saveWish } from '../src/meta/storage';
import { ridgeOnLeg } from '../src/world/ridges';
import { World } from '../src/world/world';
import { createPilot } from './bot';

describe('Tagesstrecke', () => {
  it('hängt nur vom Kalendertag ab', () => {
    expect(dailySeed(new Date(2026, 4, 31, 0, 1))).toBe(dailySeed(new Date(2026, 4, 31, 23, 59)));
    const seeds = Array.from({ length: 400 }, (_, i) => dailySeed(new Date(2026, 0, 1 + i)));
    expect(new Set(seeds).size).toBe(400);
  });

  it('bringt über die Wochen jedes Wetter', () => {
    const kinds = Array.from({ length: 40 }, (_, i) => weatherFor(dailySeed(new Date(2026, 0, 1 + i))));
    expect(new Set(kinds).size).toBe(4);
  });

  it('nennt das Datum auf Deutsch', () => {
    expect(dayKey(new Date(2026, 4, 3))).toBe('2026-05-03');
    expect(dayLabel(new Date(2026, 4, 31))).toBe('Sonntag, 31. Mai');
  });

  it('zählt Tage in Folge, auch über den Monatswechsel', () => {
    const today = new Date(2026, 2, 1, 9);
    expect(dayStreak({}, today)).toBe(0);
    expect(dayStreak({ '2026-03-01': 0 }, today)).toBe(1);
    expect(dayStreak({ '2026-02-27': 5, '2026-02-28': 5 }, today)).toBe(2);
    expect(dayStreak({ '2026-02-26': 5, '2026-02-28': 5, '2026-03-01': 5 }, today)).toBe(2);
    expect(dayStreak({ '2026-02-27': 5 }, today)).toBe(0);
  });
});

describe('Abzeichen', () => {
  function watch(weather: WeatherKind = 'cumulus', seed = 5, level: Level = 'easy') {
    const game = new Game(seed, weather);
    const earned: BadgeId[] = [];
    const watcher = new BadgeWatcher(game, level, (id) => earned.push(id));
    game.state.phase = 'flying';
    const at = (x: number, agl: number) => {
      game.state.glider.x = x;
      game.state.glider.alt = game.world.heightAt(x) + agl;
      watcher.step();
    };
    return { game, earned, watcher, at };
  }
  const land = (game: Game, change: Partial<RunResult>) => {
    const result: RunResult = {
      kind: 'airfield', surface: 'airfield', soft: false, km: 16, multiplier: 1.25, bonus: 0, points: 200, hour: 14, airfields: 0, maxAlt: 900, ...change,
    };
    game.events.emit('touchdown', { result });
  };

  it('haben eindeutige Kennungen', () => {
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(BADGES.length);
  });

  it('50 km', () => {
    const { earned, at } = watch();
    at(49300, 500);
    expect(earned).toEqual([]);
    at(49500, 500);
    at(49600, 500);
    expect(earned).toEqual(['distance']);
  });

  it('Rettung zählt nur nach echtem Tiefflug und nicht am Boden', () => {
    const { game, earned, at } = watch();
    game.state.phase = 'launch';
    at(0, 10);
    game.state.phase = 'flying';
    at(1000, 160);
    at(1100, 900);
    expect(earned).toEqual([]);
    at(1200, 140);
    at(1300, 790);
    expect(earned).toEqual([]);
    at(1400, 810);
    expect(earned).toEqual(['rescue']);
  });

  it('dreimal perfekt in Folge', () => {
    const { game, earned } = watch();
    const tap = (...list: TapQuality[]) => list.forEach((quality) => game.events.emit('tap', { quality }));
    tap('perfect', 'perfect', 'good', 'perfect', 'perfect');
    expect(earned).toEqual([]);
    tap('centred', 'perfect');
    expect(earned).toEqual(['centring']);
  });

  it('Landungen', () => {
    const cases: Array<[WeatherKind, Partial<RunResult>, BadgeId[]]> = [
      ['cumulus', {}, ['airfield', 'rhoen']],
      ['blue', {}, ['airfield', 'rhoen', 'blue']],
      ['windy', { soft: true }, ['soft', 'airfield', 'rhoen', 'windy']],
      ['showers', { hour: 20 }, ['late', 'airfield', 'rhoen', 'showers']],
      ['showers', { kind: 'outlanding', multiplier: 1, hour: 19.9 }, []],
      ['cumulus', { kind: 'outlanding', multiplier: 1, soft: true, hour: 20.2 }, ['soft', 'late']],
      ['blue', { kind: 'crash', multiplier: 0.5, hour: 20.2 }, []],
      ['blue', { multiplier: 1 }, []],
    ];
    for (const [weather, change, expected] of cases) {
      const { game, earned } = watch(weather);
      land(game, change);
      expect(earned).toEqual(expected);
    }
  });

  it('nach Gehör zählt nur in der schwersten Stufe und am Platz', () => {
    const earnedAs = (level: Level, change: Partial<RunResult> = {}) => {
      const { game, earned } = watch('cumulus', 5, level);
      land(game, change);
      return earned;
    };
    expect(earnedAs('pilot')).not.toContain('pro');
    expect(earnedAs('pro')).toContain('pro');
    expect(earnedAs('pro', { kind: 'outlanding', multiplier: 1 })).not.toContain('pro');
  });

  it('Höhenrücken nur von Anfang bis Ende tief', () => {
    const seed = 5;
    const ridge = ridgeOnLeg(new World(seed), 0) ?? ridgeOnLeg(new World(seed), 1)!;
    const fly = (from: number, to: number, agl: (x: number) => number) => {
      const { earned, at } = watch('cumulus', seed);
      for (let x = from; x <= to; x += 50) at(x, agl(x));
      return earned;
    };
    const middle = (ridge.from + ridge.to) / 2;
    expect(fly(ridge.from - 200, ridge.to + 200, () => 200)).toEqual(['ridge']);
    expect(fly(ridge.from - 200, ridge.to + 200, (x) => (Math.abs(x - middle) < 100 ? 310 : 200))).toEqual([]);
    expect(fly(ridge.from - 200, ridge.to + 200, (x) => (x < middle ? 500 : 200))).toEqual([]);
    expect(fly(ridge.from - 200, middle, () => 200)).toEqual([]);
  });

  it('sind im echten Flug erreichbar', () => {
    const earned = new Set<BadgeId>();
    for (let seed = 1; seed <= 24; seed++) {
      const game = new Game(seed);
      const watcher = new BadgeWatcher(game, 'easy', (id) => earned.add(id));
      const pilot = createPilot(game);
      game.start();
      for (let i = 0; i < 60 * 300 && game.state.phase !== 'finished'; i++) {
        game.step(pilot(), 1 / 60);
        watcher.step();
      }
    }
    for (const id of ['airfield', 'distance', 'centring'] as const) expect(earned).toContain(id);
  });
});

describe('Stufen', () => {
  it('nehmen von Stufe zu Stufe nur Hilfen weg', () => {
    const count = (aids: Aids) => Object.values(aids).filter(Boolean).length;
    for (let i = 1; i < LEVEL_IDS.length; i++) {
      const [easier, harder]: Aids[] = [LEVELS[LEVEL_IDS[i - 1]].aids, LEVELS[LEVEL_IDS[i]].aids];
      for (const key of Object.keys(harder) as Array<keyof Aids>) if (harder[key]) expect(easier[key], key).toBe(true);
      expect(count(harder)).toBeLessThan(count(easier));
    }
  });
});

describe('Speicher', () => {
  let data: Map<string, string>;
  beforeEach(() => {
    data = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('merkt sich Bestleistung, Tageswertung und Abzeichen', () => {
    data.set('sailplane.best2', '500');
    expect(loadBest('easy', 'rhoen')).toBe(500);
    expect(saveBest(500, 'easy', 'rhoen')).toBe(false);
    expect(saveBest(620, 'easy', 'rhoen')).toBe(true);
    expect(data.get('sailplane.best2')).toBe('620');

    saveDaily('2026-05-31', 300, 'easy');
    saveDaily('2026-05-31', 200, 'easy');
    saveDaily('2026-06-01', 0, 'easy');
    expect(loadDaily('easy')).toEqual({ '2026-05-31': 300, '2026-06-01': 0 });

    expect(saveBadge('soft')).toBe(true);
    expect(saveBadge('soft')).toBe(false);
    expect([...loadBadges()]).toEqual(['soft']);
  });

  it('trennt die Bestwerte der Stufen und merkt sich die Wahl', () => {
    expect(loadLevel()).toBe('easy');
    data.set('sailplane.best2', '900');
    expect(loadBest('pro', 'rhoen')).toBe(0);
    expect(saveBest(300, 'pro', 'rhoen')).toBe(true);
    saveDaily('2026-05-31', 120, 'pilot');
    expect([loadBest('easy', 'rhoen'), loadBest('pilot', 'rhoen'), loadBest('pro', 'rhoen')]).toEqual([900, 0, 300]);
    expect([loadDaily('easy'), loadDaily('pilot')]).toEqual([{}, { '2026-05-31': 120 }]);
    saveLevel('pro');
    expect(loadLevel()).toBe('pro');
    data.set('sailplane.level', '"toString"');
    expect(loadLevel()).toBe('easy');
  });

  it('trennt die Bestwerte der Regionen und merkt sich die Auswahl', () => {
    data.set('sailplane.best2', '700');
    expect([loadBest('easy', 'rhoen'), loadBest('easy', 'alpen')]).toEqual([700, 0]);
    expect(saveBest(900, 'easy', 'alpen')).toBe(true);
    expect([loadBest('easy', 'rhoen'), loadBest('easy', 'alpen'), loadBest('pilot', 'alpen')]).toEqual([700, 900, 0]);
    expect(bestAnywhere('easy')).toBe(900);

    expect(loadWish()).toEqual({ region: 'rhoen', weather: null });
    saveWish({ region: 'heide', weather: 'windy' });
    expect(loadWish()).toEqual({ region: 'heide', weather: 'windy' });
    for (const junk of ['', 'null', '[]', '{"region":"toString","weather":"valueOf"}', '7']) {
      data.set('sailplane.free', junk);
      expect(loadWish(), junk).toEqual({ region: 'rhoen', weather: null });
    }
  });

  it('übersteht kaputte Daten', () => {
    for (const junk of ['', '{', 'null', '[]', '"x"', '-3', '{"a":1,"2026-05-31":"viel"}', '[1,null,{}]', 'NaN']) {
      for (const key of ['sailplane.best2', 'sailplane.daily2', 'sailplane.badges']) data.set(key, junk);
      expect(loadBest('easy', 'rhoen'), junk).toBe(0);
      expect(loadDaily('easy'), junk).toEqual({});
      expect(loadBadges().size, junk).toBe(0);
      expect(saveBest(10, 'easy', 'rhoen'), junk).toBe(true);
      expect(saveBadge('soft'), junk).toBe(true);
      saveDaily('2026-05-31', 7, 'easy');
      expect(loadDaily('easy'), junk).toEqual({ '2026-05-31': 7 });
    }
  });

  it('hält ohne Speicher bis zum Schließen der Seite', () => {
    const blocked = () => {
      throw new Error('gesperrt');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    expect(load('test.leer')).toBeNull();
    expect(save('test.wert', 4)).toBe(false);
    expect(load('test.wert')).toBe(4);
  });
});
