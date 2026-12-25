import { approach, clamp } from '../core/math';

/** Rechnet Welt in Bildschirm um. Weiter oben sieht man weiter. */
export class Camera {
  width = 1;
  height = 1;
  scale = 0.4;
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
    const wanted = Math.max(1500 + alt * 0.75, cloudBase + 520, minHeight);
    if (!this.started) {
      this.x = focusX;
      this.velocity = velocity;
      this.viewHeight = wanted;
      this.started = true;
    }
    this.viewHeight += (wanted - this.viewHeight) * approach(0.9, dt);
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
    return this.width * (this.height < 480 ? 0.4 : 0.27);
  }
  get groundLine(): number {
    // Im Hochformat liegt der Boden über den Bildschirmtasten.
    return this.height * (this.height > this.width * 1.2 ? 0.7 : 0.88);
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
