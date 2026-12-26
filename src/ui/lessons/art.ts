/** Bausteine für die Zeichnungen, 520 mal 200 Einheiten groß. Orange heißt Steigen, Blau heißt Sinken. */

export const plane = (x: number, y: number, turn = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${turn})"><path class="plane" d="M-26 2 L-22 -9 L-17 -9 L-14 -1 L6 -4 Q18 -4 24 1 Q14 5 0 4 L-26 4Z"/><path class="wing" d="M-2 -1 L-16 -15 L-10 -15 L8 -1Z"/></g>`;
export const cloud = (x: number, y: number, s = 1) =>
  `<path class="cloud" transform="translate(${x} ${y}) scale(${s})" d="M-46 0 Q-58 -14 -40 -22 Q-36 -44 -12 -40 Q4 -56 22 -40 Q44 -40 42 -21 Q58 -14 46 0Z"/>`;
export const up = (d: string) => `<path class="up" marker-end="url(#art-up)" d="${d}"/>`;
export const down = (d: string) => `<path class="down" marker-end="url(#art-down)" d="${d}"/>`;
export const path = (d: string) => `<path class="track" d="${d}"/>`;
export const label = (x: number, y: number, text: string) => `<text x="${x}" y="${y}">${text}</text>`;
export const bird = (x: number, y: number) => `<path class="bird" d="M${x - 11} ${y - 4} Q${x - 5} ${y - 9} ${x} ${y} Q${x + 5} ${y - 9} ${x + 11} ${y - 4}"/>`;
export const sun = (x: number, y: number) => `<circle class="sun" cx="${x}" cy="${y}" r="15"/>`;
export const LAND = '<path class="land" d="M0 172 H520 V200 H0Z"/>';
export const FLAT = LAND + '<path class="crop" d="M190 172 H330 L316 200 H170Z"/>';
/** Schraube, in der man im Bart nach oben kreist */
export const spiral = (x: number, y: number) => path([0, 1, 2].map((n) => `M${x - 34} ${y - n * 28} a34 9 0 0 0 68 0 a34 9 0 0 0 -60 -7`).join(''));
