import { ballast } from './ballast';
import { final } from './final';
import { glide } from './glide';
import { landing } from './landing';
import type { Lesson } from './lesson';
import { LIFT } from './lift';
import { loading } from './loading';
import { speed } from './speed';

export * from './lesson';

export interface Chapter {
  name: string;
  lessons: readonly Lesson[];
}

const built = (...lessons: Array<Lesson | null>) => lessons.filter((l) => l !== null);

/** Aufbau der Flugschule. Was noch kommen könnte, steht in docs/lehrplan.md. */
export const CHAPTERS: readonly Chapter[] = [
  { name: 'Warum fliegt das ohne Motor?', lessons: built(glide, speed) },
  { name: 'Das Flugzeug', lessons: built(loading, ballast) },
  { name: 'Aufwinde finden', lessons: LIFT },
  { name: 'Landen', lessons: built(landing) },
  { name: 'Auf Strecke', lessons: built(final) },
].filter((c) => c.lessons.length > 0);

export const LESSONS: readonly Lesson[] = CHAPTERS.flatMap((c) => c.lessons);
