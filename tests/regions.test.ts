import { describe, expect, it } from 'vitest';
import { cloudBase } from '../src/air/day';
import { streetOnLeg } from '../src/air/streets';
import { isRegion, REGION_IDS, regionForDay, REGIONS } from '../src/config/regions';
import { TUNING } from '../src/config/tuning';
import { leeAt, ridgeLift, ridgeOnLeg } from '../src/world/ridges';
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

  it('Alpen: vor dem Kamm trägt es, im Lee sinkt es', () => {
    const world = new World(3, REGIONS.alpen);
    const ridge = ridgeOnLeg(world, 0)!;
    expect(ridgeLift(world, ridge.from + 2000, 100, 1)).toBeGreaterThan(60);
    const behind = ridge.to - 1000;
    expect(leeAt(world, ridge, behind)).toBe(1);
    expect(ridgeLift(world, behind, 300, 1)).toBeLessThan(-20);
    expect(ridgeLift(world, behind, TUNING.ridge.leeTop, 1)).toBeCloseTo(0);
  });

  it('wechseln jeden Tag und kommen alle an die Reihe', () => {
    const days = Array.from({ length: 12 }, (_, i) => regionForDay(new Date(2026, 11, 25 + i, 23, 30)));
    days.slice(1).forEach((id, i) => expect(id).not.toBe(days[i]));
    expect(new Set(days).size).toBe(REGION_IDS.length);
  });

  it('erkennen nur echte Namen', () => {
    expect(isRegion('alpen')).toBe(true);
    for (const junk of ['toString', '', null, 3]) expect(isRegion(junk)).toBe(false);
  });
});
