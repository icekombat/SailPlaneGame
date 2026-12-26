import { approach, clamp } from '../core/math';

/** Rechnet Welt in Bildschirm um. Weiter oben sieht man weiter. */
export class Camera {
  width = 1;
  height = 1;
  scale = 0.4;
  /** Wie weit das Land von oben gesehen auseinanderrückt, wächst mit der Höhe */
  spread = 1;
  private x = 0;
  private velocity = 0;
  private viewHeight = 1700;
  private started = false;

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
  }

  /** Beim nächsten Bild sofort am Ziel sein, statt dorthin zu gleiten. */
  snap(): void {
    this.started = false;
  }

  follow(focusX: number, velocity: number, alt: number, cloudBase: number, dt: number): void {
    // Im Hochformat muss trotzdem genug Strecke voraus sichtbar sein.
    const minHeight = (2500 * this.height) / this.width;
    // Am Handy steht oben die Anzeige quer über dem Bild. Auch hoch in der Welle bleibt das Flugzeug darunter.
    const clear = this.small ? alt / (this.groundLine / this.height - 0.22) : 0;
    const wanted = Math.max(1500 + alt * 0.75, cloudBase + 520, minHeight, clear);
    const spread = 1.3 + 1.2 * clamp(alt / 1500, 0, 1);
    if (!this.started) {
      this.x = focusX;
      this.velocity = velocity;
      this.viewHeight = wanted;
      this.spread = spread;
      this.started = true;
    }
    this.viewHeight += (wanted - this.viewHeight) * approach(0.9, dt);
    this.spread += (spread - this.spread) * approach(0.9, dt);
    this.velocity += (velocity - this.velocity) * approach(4, dt);
    this.x += this.velocity * dt;
    this.x += (focusX - this.x) * approach(3, dt);
    this.scale = this.height / this.viewHeight;
  }

  /** Bildschirmgröße relativ zu einem 720 Pixel hohen Fenster */
  get ui(): number {
    return clamp(Math.min(this.height / 720, this.width / 760), 0.6, 1.7);
  }
  get anchorX(): number {
    // Auf flachen Handybildschirmen links Platz für die Instrumente lassen.
    return this.flat ? Math.min(this.width * 0.46, Math.max(this.width * 0.4, 300)) : this.width * 0.27;
  }
  get groundLine(): number {
    // Im Hochformat liegt der Boden über den Bildschirmtasten.
    return this.height * (this.upright ? 0.7 : this.flat ? 0.87 : 0.845);
  }
  private get upright(): boolean {
    return this.height > this.width * 1.2;
  }
  private get flat(): boolean {
    return this.height <= 480;
  }
  private get small(): boolean {
    return this.upright || this.flat;
  }
  get left(): number {
    return this.toWorldX(0);
  }
  get right(): number {
    return this.toWorldX(this.width);
  }
  get centre(): number {
    return this.x;
  }
  sx(x: number): number {
    return this.anchorX + (x - this.x) * this.scale;
  }
  sy(alt: number): number {
    return this.groundLine - alt * this.scale;
  }
  toWorldX(sx: number): number {
    return this.x + (sx - this.anchorX) / this.scale;
  }
  toAlt(sy: number): number {
    return (this.groundLine - sy) / this.scale;
  }
}
