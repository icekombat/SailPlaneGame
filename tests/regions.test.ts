import { describe, expect, it } from 'vitest';
import { Air } from '../src/air/air';
import { cloudBase, thermalPower } from '../src/air/day';
import { streetOnLeg } from '../src/air/streets';
import { isRegion, REGION_IDS, regionForDay, REGIONS } from '../src/config/regions';
import { Game } from '../src/core/game';
import { NO_CONTROLS } from '../src/core/state';
import { TUNING } from '../src/config/tuning';
import { leeAt, peaksOf, ridgeLift, ridgeOnLeg } from '../src/world/ridges';
import { World } from '../src/world/world';

describe('Regionen', () => {
  it('halten Hänge und Straßen von den Flugplätzen fern', () => {
    for (const id of REGION_IDS)
      for (let seed = 0; seed < 60; seed++) {
        const world = new World(seed, REGIONS[id]);
        for (let leg = 0; leg < 6; leg++) {
          const ridge = ridgeOnLeg(world, leg);
          if (ridge) {
            expect(ridge.from, id).toBeGreaterThan(world.airfield(leg).x + 850);
            expect(ridge.to, id).toBeLessThan(world.airfield(leg + 1).x - 850);
          }
          const street = streetOnLeg(world, leg);
          if (street) expect(street.to, id).toBeLessThan(world.airfield(leg + 1).x + 850);
        }
      }
  });

  it('unterscheiden sich so, wie es die Auswahl verspricht', () => {
    const share = (id: 'heide' | 'alpen', kind: 'field' | 'ridge') => {
      let hits = 0;
      for (let seed = 0; seed < 20; seed++) for (let x = 0; x < 90000; x += 500) if (new World(seed, REGIONS[id]).surfaceAt(x) === kind) hits++;
      return hits / (20 * 180);
    };
    expect(share('heide', 'ridge')).toBe(0);
    expect(share('heide', 'field')).toBeGreaterThan(share('alpen', 'field') * 1.8);
    expect(share('alpen', 'ridge')).toBeGreaterThan(0.25);
  });

  it('kein Gipfel ragt bis in die Wolken', () => {
    for (const id of REGION_IDS)
      for (let seed = 0; seed < 40; seed++) {
        const world = new World(seed, REGIONS[id]);
        for (let x = 0; x < 50000; x += 250) expect(world.heightAt(x)).toBeLessThan(cloudBase(11, REGIONS[id]) - 300);
      }
  });

  it('Alpen: an der Windseite jedes Gipfels steigt es, dahinter sinkt es', () => {
    for (let seed = 0; seed < 20; seed++) {
      const world = new World(seed, REGIONS.alpen);
      const ridge = ridgeOnLeg(world, 0)!;
      const highest = peaksOf(world, ridge).reduce((a, b) => (b.height > a.height ? b : a));
      expect(ridgeLift(world, highest.x - highest.front * 0.2, 100, 1)).toBeGreaterThan(50);
      expect(leeAt(world, highest.x + highest.back * 0.4)).toBeGreaterThan(0.5);
      expect(ridgeLift(world, highest.x + highest.back * 0.4, 100, 1)).toBeLessThan(-20);
      expect(ridgeLift(world, highest.x + highest.back * 0.4, TUNING.peak.leeTop, 1)).toBeCloseTo(0);
    }
  });

  it('Alpen: am Hang kann man sich über jeden Gipfel hochkreisen', () => {
    for (let seed = 0; seed < 12; seed++) {
      const game = new Game(seed, 'windy', undefined, REGIONS.alpen);
      const s = game.state;
      const ridge = ridgeOnLeg(game.world, 0)!;
      const peak = peaksOf(game.world, ridge)[1];
      const x = peak.x - peak.front * 0.2;
      s.phase = 'flying';
      Object.assign(s.glider, { x, alt: game.world.heightAt(x) + 130, speed: 460 });
      game.step({ ...NO_CONTROLS, action: true });
      for (let t = 0; t < 20 && game.state.phase === 'circling'; t += TUNING.step) game.step(NO_CONTROLS);
      expect(s.glider.alt, `Strecke ${seed}`).toBeGreaterThan(game.world.heightAt(peak.x) + 60);
    }
  });

  it('nach Sonnenuntergang trägt nirgends mehr etwas, auch nicht am Hang und in der Welle', () => {
    const dark = 60 + (TUNING.day.endHour - TUNING.day.startHour) * TUNING.day.secondsPerHour;
    for (const id of REGION_IDS) {
      const world = new World(3, REGIONS[id]);
      const air = new Air(3, world, 'windy');
      for (let x = 0; x < 50000; x += 150) for (const agl of [60, 300, 1100]) expect(air.liftAt(x, world.heightAt(x) + agl, dark), id).toBeLessThan(5);
    }
  });

  it('über Wasser gibt es keine Bärte, und am Start ist fester Boden', () => {
    let wet = 0;
    for (const id of ['kueste', 'seen'] as const)
      for (let seed = 0; seed < 30; seed++) {
        const world = new World(seed, REGIONS[id]);
        const air = new Air(seed, world);
        for (const t of air.thermalsBetween(0, 90000)) if (t.id > 1) expect(world.surfaceAt(t.x)).not.toBe('water');
        for (let x = 0; x < 4000; x += 100) expect(world.surfaceAt(x)).not.toBe('water');
        for (let x = 0; x < 90000; x += 650) if (world.surfaceAt(x) === 'water') wet++;
      }
    expect(wet).toBeGreaterThan(500);
  });

  it('auf der Hochfläche der Alb kann man landen, am Trauf steigt es', () => {
    let fields = 0;
    for (let seed = 0; seed < 30; seed++) {
      const world = new World(seed, REGIONS.alb);
      for (let leg = 0; leg < 4; leg++) {
        const ridge = ridgeOnLeg(world, leg);
        if (!ridge) continue;
        let best = 0;
        for (let x = ridge.from; x < ridge.from + 2500; x += 50) best = Math.max(best, ridgeLift(world, x, 100, 1));
        expect(best, `Strecke ${seed}/${leg}`).toBeGreaterThan(60);
        for (let x = ridge.from; x < ridge.to; x += 400) if (world.surfaceAt(x) === 'field') fields++;
      }
    }
    expect(fields).toBeGreaterThan(50);
  });

  it('der Norden ist platt, die Alpen sind es nicht', () => {
    const relief = (id: 'heide' | 'alpen') => {
      const world = new World(4, REGIONS[id]);
      const heights = Array.from({ length: 400 }, (_, i) => world.heightAt(i * 100));
      return Math.max(...heights) - Math.min(...heights);
    };
    expect(relief('heide')).toBeLessThan(15);
    expect(relief('alpen')).toBeGreaterThan(700);
  });

  it('Bayerischer Wald: die Bärte kommen spät, dann aber kräftig, und Felder sind rar', () => {
    const { bayerwald, rhoen } = REGIONS;
    expect(thermalPower(11, bayerwald) * bayerwald.thermals).toBeLessThan(thermalPower(11, rhoen) * rhoen.thermals * 0.85);
    expect(thermalPower(15, bayerwald) * bayerwald.thermals).toBeGreaterThan(thermalPower(15, rhoen) * rhoen.thermals * 1.1);
    expect(bayerwald.ground.field).toBeLessThan(0.2);
  });

  it('Thüringer Wald: erst das flache Becken, dann ein langer Kamm', () => {
    let ridges = 0;
    for (let seed = 0; seed < 20; seed++) {
      const world = new World(seed, REGIONS.thueringen);
      for (let leg = 0; leg < 6; leg++) {
        const ridge = ridgeOnLeg(world, leg);
        if (!ridge) continue;
        ridges++;
        expect(ridge.to - ridge.from).toBeGreaterThan(8000);
        for (let x = world.airfield(leg).x; x < ridge.from; x += 200) expect(world.heightAt(x)).toBeLessThan(60);
      }
    }
    expect(ridges).toBeGreaterThan(90);
  });

  it('wechseln jeden Tag und kommen alle an die Reihe', () => {
    const days = Array.from({ length: REGION_IDS.length }, (_, i) => regionForDay(new Date(2027, 0, 1 + i, 23, 30)));
    days.slice(1).forEach((id, i) => expect(id).not.toBe(days[i]));
    expect(new Set(days).size).toBe(REGION_IDS.length);
    const turn = Array.from({ length: 30 }, (_, i) => regionForDay(new Date(2026, 11, 17 + i)));
    turn.slice(1).forEach((id, i) => expect(id).not.toBe(turn[i]));
  });

  it('behalten für vergangene Tage die alte Tagesstrecke', () => {
    // Vor den beiden neuen Regionen gerechnet: Tagesnummer durch zwölf.
    const days = [[2026, 8, 1], [2026, 11, 26], [2026, 11, 27], [2026, 11, 28], [2026, 11, 31]] as const;
    expect(days.map(([y, m, d]) => regionForDay(new Date(y, m, d)))).toEqual(['alb', 'harz', 'sachsen', 'rhoen', 'schwarzwald']);
  });

  it('erkennen nur echte Namen', () => {
    expect(isRegion('alpen')).toBe(true);
    for (const junk of ['toString', '', null, 3]) expect(isRegion(junk)).toBe(false);
  });
});
