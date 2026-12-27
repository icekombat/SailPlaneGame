import { describe, expect, it } from 'vitest';
import { adjust, cardOf, decodeCustom, encodeCustom, kindOf, presetOf, readCustom, regionUnder, skyOf, SLIDERS, type Custom } from '../src/air/custom';
import { showerLift, showersOnLeg, WEATHER, type WeatherKind } from '../src/air/weather';
import { REGION_IDS, REGIONS, type RegionId } from '../src/config/regions';
import { CALM } from '../src/config/rules';
import { Game } from '../src/core/game';
import { loadWish, save, saveWish } from '../src/meta/storage';
import { conditions, shareText, type ShareInfo } from '../src/ui/share-text';
import { createPilot, SKILLED } from './bot';

const KINDS = Object.keys(WEATHER) as WeatherKind[];
const POOR: Custom = { lift: 0, base: 0, wind: 1, gap: 2, rain: 0, clouds: true };
const RICH: Custom = { lift: 2, base: 2, wind: 2, gap: 0, rain: 2, clouds: true };

const gameWith = (region: RegionId, custom: Custom | null, weather: WeatherKind = custom ? kindOf(custom) : 'cumulus', seed = 5) =>
  new Game(seed, weather, CALM, REGIONS[region], null, false, custom);

/** Die Luft an vielen Orten, Höhen und Zeiten */
function air(game: Game): number[] {
  const out: number[] = [];
  for (const time of [5, 60, 140, 230])
    for (let x = 0; x < 48000; x += 370) for (const alt of [200, 700, 1300, 2100]) out.push(game.air.liftAt(x, alt, time), game.air.lean(x, alt, time));
  return out;
}

describe('Eigenes Wetter', () => {
  it('Wetterkarten ergeben genau ihre bisherigen Werte', () => {
    for (const kind of KINDS) {
      const sky = skyOf(kind, null);
      expect([sky.thermals, sky.wind, sky.name, sky.tip]).toEqual([WEATHER[kind].thermals, WEATHER[kind].wind, WEATHER[kind].name, WEATHER[kind].tip]);
      expect([sky.clouds, sky.waves, sky.showers, sky.spacing]).toEqual([kind !== 'blue', kind === 'windy', kind === 'showers' ? 1 : 0, 1]);
      expect(cardOf(presetOf(kind))).toBe(kind);
    }
  });

  it.each(REGION_IDS)('lässt in %s die Luft unverändert, solange die Regler wie auf der Karte stehen', (region) => {
    for (const kind of KINDS) {
      const plain = gameWith(region, null, kind);
      const same = gameWith(region, presetOf(kind), kind);
      expect(same.world.region).toEqual(plain.world.region);
      expect(air(same)).toEqual(air(plain));
    }
  });

  it('gibt bei gleichem Seed und gleichen Reglern denselben Tag', () => {
    expect(air(gameWith('alpen', RICH))).toEqual(air(gameWith('alpen', RICH)));
    expect(air(gameWith('alpen', RICH))).not.toEqual(air(gameWith('alpen', POOR)));
  });

  it('verstellt jeder Regler etwas Spürbares', () => {
    const at = (change: Partial<Custom>) => ({ ...presetOf('cumulus'), ...change });
    const thermals = (c: Custom) => gameWith('rhoen', c).air.thermalsBetween(0, 100000).length;
    expect(skyOf('cumulus', at({ lift: 2 })).thermals / skyOf('cumulus', at({ lift: 0 })).thermals).toBeGreaterThan(1.7);
    expect(regionUnder(REGIONS.rhoen, at({ base: 2 })).base / regionUnder(REGIONS.rhoen, at({ base: 0 })).base).toBeGreaterThan(1.6);
    expect(skyOf('cumulus', at({ wind: 2 })).wind / skyOf('cumulus', at({ wind: 0 })).wind).toBeGreaterThan(3);
    expect(thermals(at({ gap: 0 }))).toBeGreaterThan(thermals(at({ gap: 2 })) * 1.6);
    const showers = (amount: number) => [1, 2, 3].flatMap((leg) => showersOnLeg(5, leg, 30, amount)).length;
    expect([showers(0), showers(1), showers(2)]).toEqual([0, 3, 6]);
    // Der zusätzliche Schauer regnet wirklich.
    let sinks = 0;
    for (let time = 0; time < 72; time++) {
      const [second] = showersOnLeg(5, 2, time, 2);
      if (showerLift(5, second.x, 700, 1600, time, 2) < -60) sinks++;
    }
    expect(sinks).toBeGreaterThan(20);
  });

  it('bringt bei starkem Wind Leewellen', () => {
    expect(skyOf('cumulus', { ...presetOf('cumulus'), wind: 2 }).waves).toBe(true);
    expect(skyOf('windy', { ...presetOf('windy'), wind: 1 }).waves).toBe(false);
  });

  it('macht aus einer verstellten Karte eigenes Wetter und zurück', () => {
    const random = () => 0.5;
    const changed = adjust({ weather: 'windy', custom: null }, 'set:base:2', random);
    expect(changed.custom).toEqual({ ...presetOf('windy'), base: 2 });
    expect(skyOf('windy', changed.custom).name).toBe('Eigenes Wetter');
    expect(adjust(changed, 'set:base:1', random)).toEqual({ weather: 'windy', custom: null });
    expect(adjust(changed, 'reset', random)).toEqual({ weather: 'cumulus', custom: null });
    // Aus Zufall wird erst beim Verstellen etwas Bestimmtes, Aufklappen allein ändert nichts.
    expect(adjust({ weather: null, custom: null }, 'open', random)).toEqual({ weather: null, custom: null });
    expect(adjust({ weather: null, custom: null }, 'set:lift:7', random)).toEqual({ weather: null, custom: null });
    expect(adjust({ weather: null, custom: null }, 'set:gap:2', random).custom!.gap).toBe(2);
    expect(adjust({ weather: null, custom: null }, 'dice', () => 0.99).custom).toEqual({ lift: 2, base: 2, wind: 2, gap: 2, rain: 2, clouds: true });
  });

  it('lässt es ohne Wolken blau, bis Schauer dazukommen', () => {
    const blue = adjust({ weather: 'blue', custom: null }, 'set:wind:2', Math.random);
    expect(blue.custom!.clouds).toBe(false);
    expect(adjust(blue, 'set:rain:1', Math.random).custom?.clouds ?? true).toBe(true);
  });

  it('übersteht kaputte Werte im Speicher und in der Adresse', () => {
    for (const bad of [null, 7, 'x', [], {}, { ...POOR, lift: 3 }, { ...POOR, base: '1' }, { ...POOR, clouds: 1 }]) expect(readCustom(bad)).toBeNull();
    expect(readCustom({ ...POOR, extra: 1 })).toEqual(POOR);
    save('sailplane.free', { region: 'heide', weather: 'blue', custom: { lift: 'viel' } });
    expect(loadWish()).toEqual({ region: 'heide', weather: 'blue' });
    saveWish({ region: 'harz', weather: 'windy', custom: RICH });
    expect(loadWish()).toEqual({ region: 'harz', weather: 'windy', custom: RICH });
    for (const custom of [POOR, RICH, presetOf('blue')]) expect(decodeCustom(encodeCustom(custom))).toEqual(custom);
    for (const bad of [null, '', '999999', '1111', '1111111']) expect(decodeCustom(bad)).toBeNull();
    expect(SLIDERS.map((s) => s.steps.length)).toEqual([3, 3, 3, 3, 3]);
  });

  it('heißt beim Teilen „Eigenes Wetter“ und lässt sich nachfliegen', () => {
    const info: ShareInfo = { region: 'heide', weather: 'cumulus', custom: POOR, level: 'easy', seed: 9, day: null, result: { kind: 'airfield', km: 20, points: 250 } as ShareInfo['result'] };
    expect(conditions(info)).toContain('Eigenes Wetter');
    expect(shareText(info, null)).toContain(`&custom=${encodeCustom(POOR)}`);
  });

  it.each([['karg', POOR], ['karg mit Wind und Regen', { ...POOR, wind: 2, rain: 2 } as Custom], ['üppig', RICH]] as const)(
    'bleibt %s in allen Regionen spielbar und endet am Abend',
    (_name, custom) => {
      for (const region of REGION_IDS) {
        let km = 0;
        for (const seed of [1, 2, 3]) {
          const game = gameWith(region, custom, kindOf(custom), seed);
          const pilot = createPilot(game, SKILLED);
          game.start();
          for (let i = 0; i < 600 * 60 && game.state.phase !== 'finished'; i++) game.step(pilot(), 1 / 60);
          expect(game.state.result, `${region} ${seed}`).not.toBeNull();
          // Sonnenuntergang ist nach 234 Sekunden, die letzten Schauer vergehen bis 320, dann bleibt nur Gleiten.
          expect(game.state.time, `${region} ${seed}`).toBeLessThan(370);
          expect(Number.isFinite(game.state.glider.x + game.state.glider.alt)).toBe(true);
          km = Math.max(km, game.state.result!.km);
        }
        expect(km, region).toBeGreaterThan(8);
      }
    },
  );
});
