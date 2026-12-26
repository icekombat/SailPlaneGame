/** Ab diesem Bildabstand gilt ein Bild als langsam, das sind weniger als 42 je Sekunde. */
const SLOW = 0.024;
/** Längere Pausen kommen von verdeckten Fenstern oder Ladevorgängen und zählen nicht. */
const GAP = 0.09;
/** So viele Sekunden am Stück werden beurteilt. */
const WINDOW = 4;
/** Stufen der Bildschärfe */
const STEPS = [1, 0.8, 0.65] as const;

/**
 * Senkt auf Geräten, die dauerhaft nicht nachkommen, die Auflösung etwas. Es geht nur abwärts:
 * Hilft eine Stufe nicht, etwa weil ein Sparmodus die Bildrate begrenzt, wird sie einmal
 * zurückgenommen, und danach bleibt alles, wie es ist.
 */
export class Quality {
  private step = 0;
  private settled = false;
  private time = 0;
  private frames = 0;
  private slow = 0;
  /** Mittlerer Bildabstand vor dem letzten Schritt */
  private before = 0;

  get scale(): number {
    return STEPS[this.step];
  }

  /** Neu messen, etwa nach einer Pause oder einer neuen Fenstergröße */
  restart(): void {
    this.time = this.frames = this.slow = 0;
  }

  /** Nimmt den Abstand zum letzten Bild entgegen. true, wenn sich `scale` geändert hat. */
  note(dt: number): boolean {
    if (this.settled) return false;
    if (dt <= 0 || dt > GAP) {
      this.restart();
      return false;
    }
    this.time += dt;
    this.frames++;
    if (dt > SLOW) this.slow++;
    if (this.time < WINDOW) return false;
    const mean = this.time / this.frames;
    const lagging = this.slow > this.frames * 0.7;
    this.restart();
    if (this.before && mean > this.before * 0.9) {
      this.settled = true;
      this.step--;
      return true;
    }
    this.before = 0;
    if (!lagging) return false;
    if (this.step === STEPS.length - 1) {
      this.settled = true;
      return false;
    }
    this.before = mean;
    this.step++;
    return true;
  }
}
