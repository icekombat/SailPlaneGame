import { describe, expect, it } from 'vitest';
import type { RunResult } from '../src/core/state';
import { shareLink, shareText, type ShareInfo } from '../src/ui/share-text';

const result: RunResult = { kind: 'airfield', surface: 'airfield', soft: true, km: 43.24, multiplier: 1.5, bonus: 50, points: 699, hour: 17, airfields: 2, maxAlt: 1500 };
const free: ShareInfo = { region: 'alpen', weather: 'windy', level: 'pilot', seed: 123, day: null, result };
const daily: ShareInfo = { ...free, seed: 20260531, day: '2026-05-31' };
const place = (href: string) => new URL(href);

describe('Teiltext', () => {
  it('nennt bei der Tagesstrecke das Datum', () => {
    expect(shareText(daily, null)).toBe('Endanflug: 43,2 km, 699 Punkte, am Platz gelandet\nTagesstrecke vom 31. Mai 2026 · Alpen · Starker Wind · Pilot\nZum Nachfliegen im freien Flug mit dem Vereinsflugzeug: ?seed=20260531&weather=windy&region=alpen');
  });

  it('nennt bei freien Flügen die Angaben zum Nachfliegen', () => {
    expect(shareText(free, null)).toContain('Zum Nachfliegen: ?seed=123&weather=windy&region=alpen');
    expect(shareText({ ...free, plane: 'ASK 21' }, null)).toContain('Pilot · ASK 21');
  });

  it('nennt jede Landeart', () => {
    expect(shareText({ ...free, result: { ...result, kind: 'crash' } }, null)).toContain('Bruchlandung');
    expect(shareText({ ...free, result: { ...result, kind: 'outlanding' } }, null)).toContain('Außenlandung');
  });

  it('hängt einen Link nur auf einem echten Host an', () => {
    expect(shareLink(place('https://endanflug.example/spiel/?seed=9#x'), free)).toBe('https://endanflug.example/spiel/?seed=123&weather=windy&region=alpen');
    const dailyUrl = shareLink(place('https://endanflug.example/'), daily);
    expect(dailyUrl).toBe('https://endanflug.example/?seed=20260531&weather=windy&region=alpen');
    expect(shareText(daily, dailyUrl)).toContain(`im freien Flug mit dem Vereinsflugzeug: ${dailyUrl}`);
    for (const href of ['file:///C:/spiel/index.html', 'http://localhost:5173/', 'http://127.0.0.1:5173/', 'http://[::1]:5173/', 'http://192.168.0.7:5173/', 'http://172.20.1.1/', 'http://rechner/', 'http://rechner.local/'])
      expect(shareLink(place(href), free)).toBeNull();
    expect(shareText(free, 'https://endanflug.example/?seed=123')).not.toContain('Nachfliegen');
  });
});
