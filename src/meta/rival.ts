import { flyRival, type FlightLesson } from '../school/lesson';
import { GhostRecorder, type GhostTrack } from './ghost';

/** Das Vergleichsflugzeug einer Lektion als Geist. Es fliegt immer gleich, egal was der Schüler tut. */
export function rivalGhost(lesson: FlightLesson): GhostTrack | null {
  let recorder: GhostRecorder | null = null;
  if (!flyRival(lesson, (game) => (recorder = new GhostRecorder(game)), () => recorder!.record())) return null;
  return { ...(recorder as GhostRecorder | null)!.finish(0), name: lesson.rival!.name, rival: true };
}
