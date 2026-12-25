/** Regler ohne Knackser. Kleinste Änderungen werden übersprungen, das spart Automationspunkte. */
export class Glide {
  private target: number;

  constructor(private readonly param: AudioParam, initial = param.value) {
    param.value = initial;
    this.target = initial;
  }

  to(value: number, now: number, time: number): void {
    if (value === this.target || (value !== 0 && Math.abs(value - this.target) < Math.abs(value) * 0.003)) return;
    this.target = value;
    this.param.setTargetAtTime(value, now, time);
  }
}

export function gainNode(ctx: BaseAudioContext, out: AudioNode, value = 0): GainNode {
  const node = ctx.createGain();
  node.gain.value = value;
  node.connect(out);
  return node;
}

export function filterNode(ctx: BaseAudioContext, out: AudioNode, type: BiquadFilterType, freq: number, q: number): BiquadFilterNode {
  const node = ctx.createBiquadFilter();
  node.type = type;
  node.frequency.value = freq;
  node.Q.value = q;
  node.connect(out);
  return node;
}
