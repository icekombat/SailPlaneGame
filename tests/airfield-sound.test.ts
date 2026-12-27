import { describe, expect, it } from 'vitest';
import { birdSong, breeze, HOVER_AGAIN, HOVER_GAP, HoverGate, larkSong, PAUSE, Timetable, twilight, type Due } from '../src/audio/airfield';
import { hash } from '../src/core/random';

const createRng = (seed: number) => {
  let i = 0;
  return () => hash(seed, i++);
};

/** Ein Ablauf in Schritten eines Bilds */
function run(hour: number, seconds: number, seed = 1) {
  const plan = new Timetable(createRng(seed));
  const out: Array<Due & { at: number }> = [];
  for (let at = 0; at < seconds; at += 1 / 60) out.push(...plan.due(at, hour).map((d) => ({ ...d, at })));
  return out;
}
const of = (list: ReturnType<typeof run>, ...what: string[]) => list.filter((d) => what.includes(d.what));

describe('Zeitplan am Flugplatz', () => {
  it('lässt bei Tag die Lerche singen, aber keine Grillen und keine Amsel', () => {
    const day = run(14, 600);
    expect(of(day, 'lark').length).toBeGreaterThan(15);
    expect(of(day, 'finch', 'tit', 'cuckoo').length).toBeGreaterThan(20);
    expect(of(day, 'cricket', 'blackbird')).toHaveLength(0);
  });

  it('bringt in der Dämmerung Grillen und Amsel statt der Tagvögel', () => {
    const night = run(20.25, 600);
    expect(twilight(20.25)).toBe(1);
    expect(of(night, 'cricket').length).toBeGreaterThan(400);
    expect(of(night, 'blackbird').length).toBeGreaterThan(40);
    expect(of(night, 'lark', 'finch', 'tit', 'cuckoo', 'tow')).toHaveLength(0);
  });

  it('schickt Winde und Schlepp selten, mit langen und ungleichen Pausen', () => {
    const visitors = of(run(14, 3600), 'winch', 'tow');
    const gaps = visitors.slice(1).map((v, i) => v.at - visitors[i].at);
    expect(visitors[0].at).toBeGreaterThan(15);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(PAUSE.visitor[0]);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(30);
    expect(of(visitors, 'winch').length).toBeGreaterThan(5);
    expect(of(visitors, 'tow').length).toBeGreaterThan(5);
  });

  it('holt nach einer Lücke nichts gesammelt nach', () => {
    const plan = new Timetable(createRng(3));
    plan.due(0, 14);
    expect(plan.due(1000, 14).length).toBeLessThanOrEqual(3);
    expect(plan.due(1000.1, 14)).toHaveLength(0);
  });

  it('lässt den Wind schwellen, ohne dass er verstummt', () => {
    const values = Array.from({ length: 600 }, (_, i) => breeze(i * 0.5));
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0.5);
    expect(Math.max(...values)).toBeLessThanOrEqual(1.5);
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.4);
  });
});

describe('Vogelstimmen', () => {
  const rand = createRng(5);
  const songs = [...Array.from({ length: 20 }, () => larkSong(0, rand).flat()), ...(['finch', 'tit', 'blackbird', 'cricket'] as const).map((k) => birdSong(k, 0, rand))];

  it('sind zeitlich geordnet und überlappen sich nicht', () => {
    for (const song of songs) song.slice(1).forEach((s, i) => expect(s.at).toBeGreaterThanOrEqual(song[i].at + song[i].length - 1e-9));
  });

  it('bleiben in ihrer Tonlage', () => {
    for (const song of songs.slice(0, 20)) for (const s of song) {
      expect(Math.min(s.from, s.to)).toBeGreaterThanOrEqual(2000);
      expect(Math.max(s.from, s.to)).toBeLessThanOrEqual(6000);
    }
    for (const s of songs.flat()) expect(s.from).toBeGreaterThan(1200);
  });

  it('die Lerche singt nie länger als die Pause bis zum nächsten Lied', () => {
    for (const song of songs.slice(0, 20)) expect(song.at(-1)!.at).toBeLessThan(PAUSE.lark[0]);
  });
});

describe('Laut am Ort', () => {
  it('kommt bei einem neuen Ort, aber nicht öfter als alle paar Zehntel', () => {
    const gate = new HoverGate();
    expect(gate.pick('free', 1)).toBe('free');
    expect(gate.pick('free', 1.1)).toBeNull();
    expect(gate.pick('school', 1 + HOVER_GAP / 2)).toBeNull();
    expect(gate.pick('hangar', 1 + HOVER_GAP * 2)).toBe('hangar');
  });

  it('bleibt beim Zittern am Rand still', () => {
    const gate = new HoverGate();
    gate.pick('free', 0);
    for (let t = 0.1; t < 3; t += 0.1) {
      expect(gate.pick(null, t)).toBeNull();
      expect(gate.pick('free', t + 0.05)).toBeNull();
    }
    gate.pick(null, 4);
    expect(gate.pick('free', 4 + HOVER_AGAIN + 0.1)).toBe('free');
  });

  it('schweigt über das, was nach einem Seitenwechsel schon unter der Maus liegt', () => {
    const gate = new HoverGate();
    gate.reset(null, 5);
    expect(gate.pick('hangar', 5.05)).toBeNull();
    expect(gate.pick('school', 6)).toBe('school');
  });
});
