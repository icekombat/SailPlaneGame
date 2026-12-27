/**
 * Misst, wie oft man ohne eigene Schuld früh am Boden steht. „Falle“: Der geübte Testpilot landet
 * vor 15 Uhr nicht auf einem Platz, und mit sechs anderen Einstellungen am selben Tag auch nicht.
 *
 * Ziel über alle Regionen mit je 40 Tagen: unter 1 % bei Flugschüler und Pilot, unter 3 % bei
 * Nach Gehör. Damit jede Datei kurz bleibt, prüft jede ein Drittel der Regionen mit seinem Anteil
 * am Erlaubten. Wer alle drei besteht, hält das Ziel auch zusammen ein.
 */
import { expect, it } from 'vitest';
import { LEVELS, type Level } from '../src/config/levels';
import { REGION_IDS, REGIONS, type Region } from '../src/config/regions';
import { flyBot, SKILLED } from './bot';

const OTHERS = [25, 35, 42, 60, 75, 95];
const SEEDS = Array.from({ length: 40 }, (_, i) => 3000 + i);
/**
 * Größte erlaubte Zahl von Fallen je Drittel (je 160 bis 200 Flüge). Zusammen höchstens 4 von 560
 * (unter 1 %), bei Nach Gehör 14 (unter 3 %). Das mittlere Drittel mit dem Harz ist das schwerste.
 */
const ALLOWED: Record<Level, readonly [number, number, number]> = { easy: [1, 2, 1], pilot: [1, 2, 1], pro: [5, 6, 3] };

/** `chooses`: Der Testpilot wechselt zwischen den Wolkenreihen. Er darf nicht öfter festsitzen als einer, der es lässt. */
export function measure(level: Level, third: 0 | 1 | 2, chooses = false): void {
  const ids = REGION_IDS.filter((_, i) => Math.floor((i * 3) / REGION_IDS.length) === third);
  it(`${LEVELS[level].name}${chooses ? ', mit Wechsel' : ''}: kaum Fallen in ${ids.join(', ')}`, () => {
    const trapped = (seed: number, region: Region, minLift: number) => {
      const { result } = flyBot(seed, { ...SKILLED, chooses, minLift }, 'cumulus', 1 / 60, LEVELS[level].rules, region);
      return result!.hour < 15 && result!.kind !== 'airfield';
    };
    let early = 0;
    const traps: string[] = [];
    for (const id of ids) {
      for (const seed of SEEDS) {
        if (!trapped(seed, REGIONS[id], SKILLED.minLift)) continue;
        early++;
        if (OTHERS.every((minLift) => trapped(seed, REGIONS[id], minLift))) traps.push(`${id}:${seed}`);
      }
    }
    console.log(`${level} ${third}: ${early} früh am Boden, ${traps.length} Fallen von ${ids.length * SEEDS.length} ${traps.join(' ')}`);
    expect(traps.length).toBeLessThanOrEqual(ALLOWED[level][third]);
  }, 180000);
}
