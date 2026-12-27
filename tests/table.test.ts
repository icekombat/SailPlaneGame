import { describe, expect, it } from 'vitest';
import { REGION_IDS, REGIONS } from '../src/config/regions';
import { chosenBox, flagBox, flagSize, nameBox, overlaps, placeNames, projection, spreadFlags } from '../src/ui/flags';

describe('Fähnchen auf dem Kartentisch', () => {
  // Größe des Kartenblatts auf den Bildschirmen, vom kleinen Handy bis zum großen Monitor
  const papers = [[240, 230], [282, 262], [372, 374], [380, 460], [430, 575], [470, 430], [552, 680], [830, 1020]] as const;

  it.each(papers)('stehen auf einem Blatt von %i x %i frei und auf der Karte', (w, h) => {
    const paper = { x: 40, y: 30, w, h };
    const geo = projection(paper);
    const size = flagSize(paper);
    const spots = REGION_IDS.map((id) => {
      const [x, y] = geo(REGIONS[id].lon, REGIONS[id].lat);
      return { x, y };
    });
    const flags = spreadFlags(spots, size, paper);
    const boxes = flags.map((f) => flagBox(f, size));

    expect(size).toBeGreaterThanOrEqual(34);
    boxes.forEach((box, i) => {
      expect(box.x, REGION_IDS[i]).toBeGreaterThanOrEqual(paper.x);
      expect(box.y, REGION_IDS[i]).toBeGreaterThanOrEqual(paper.y);
      expect(box.x + box.w, REGION_IDS[i]).toBeLessThanOrEqual(paper.x + paper.w);
      expect(box.y + box.h, REGION_IDS[i]).toBeLessThanOrEqual(paper.y + paper.h);
      for (let j = i + 1; j < boxes.length; j++) expect(overlaps(box, boxes[j]), `${REGION_IDS[i]} und ${REGION_IDS[j]}`).toBe(false);
      // Weit weg vom echten Ort darf kein Fähnchen rutschen.
      expect(Math.hypot(flags[i].x - spots[i].x, flags[i].y - spots[i].y), REGION_IDS[i]).toBeLessThan(size);
    });

    // Namen verdecken weder Fähnchen noch andere Namen, der gewählte ist immer zu lesen.
    const names = REGION_IDS.map((id) => ({ w: REGIONS[id].name.length * 7 + 10, h: 18 }));
    for (let chosen = 0; chosen < REGION_IDS.length; chosen++) {
      const sides = placeNames(flags, names, size, chosen, paper);
      expect(sides[chosen]).not.toBeNull();
      const placed = sides.flatMap((side, i) => (side && i !== chosen ? [{ i, box: nameBox(flags[i], size, side, names[i].w, names[i].h) }] : []));
      for (const { i, box } of placed) {
        expect(overlaps(box, chosenBox(flags[chosen], size)) && i !== chosen, `Name ${REGION_IDS[i]} auf dem gewählten`).toBe(false);
        boxes.forEach((other, j) => expect(j !== i && overlaps(box, other), `Name ${REGION_IDS[i]} auf ${REGION_IDS[j]}`).toBe(false));
        for (const b of placed) expect(b.i !== i && overlaps(box, b.box), `Namen ${REGION_IDS[i]} und ${REGION_IDS[b.i]}`).toBe(false);
      }
    }
  });
});
