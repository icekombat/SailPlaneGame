/** Kalendertag nach Ortszeit, zum Beispiel 2026-05-31. */
export const dayKey = (date: Date): string =>
  [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');

/** Das Datum als Zahl, etwa 20260531. So lässt sich eine Tagesstrecke später mit ?seed= nachfliegen. */
export const dailySeed = (date: Date): number => Number(dayKey(date).replaceAll('-', ''));

export const dayLabel = (date: Date): string =>
  date.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });

/** Geflogene Tage in Folge. Wer heute noch nicht geflogen ist, behält die Serie bis gestern. */
export function dayStreak(scores: Record<string, number>, today: Date): number {
  const flown = (daysAgo: number) =>
    dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysAgo)) in scores;
  const first = flown(0) ? 0 : 1;
  let count = 0;
  while (flown(first + count)) count++;
  return count;
}
