import type { Game } from '../../core/game';

/** Baut eine Anzeige für den Übungsflug auf und liefert, was sie in jedem Bild auf den Stand bringt. */
export type Live = (root: HTMLElement) => (game: Game) => void;

/** Baut eine Werkstatt auf. `solved` genau dann rufen, wenn die Aufgabe geschafft ist, danach darf man weiterprobieren. */
export type Workshop = (root: HTMLElement, solved: () => void) => void;

export interface LessonView {
  /** Inhalt eines SVG mit 520 mal 200 Einheiten, Bausteine in art.ts */
  art: string;
  live?: Live;
  workshop?: Workshop;
}
