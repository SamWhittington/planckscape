/** How fast it is drawn back (per second): of a sudden step nine tenths are made good in a fifth of a second. */
const PULL = 20;

/**
 * What is seen follows what was computed as a weight on a spring follows the hand, damped so that it never swings
 * over. It holds by how much the one still differs from the other, number by number: neither place nor speed ever
 * jumps, and at rest nothing is left, so that then one sees what was computed and nothing else.
 */
export class Spring {
  readonly off: Float32Array;
  private readonly speed: Float32Array;
  /** Whether anything is left. */
  moving = false;

  constructor(
    size: number,
    /** What counts as nothing. */
    private readonly least: number,
    private readonly pull = PULL,
  ) {
    this.off = new Float32Array(size);
    this.speed = new Float32Array(size);
  }

  /** What was computed goes from one value to another; what is seen stays for now where it is. */
  shift(from: ArrayLike<number>, to: ArrayLike<number>): void {
    const { off } = this;
    for (let i = 0; i < off.length; i++) off[i] += from[i] - to[i];
    this.moving = true;
  }

  /** Time goes on. The equation x″ = −2p x′ − p² x is solved exactly, so that frames may take as long as they like. */
  step(dt: number): boolean {
    if (!this.moving) return false;
    const { off, speed, pull, least } = this;
    const fade = Math.exp(-pull * dt);
    let most = 0;
    for (let i = 0; i < off.length; i++) {
      const both = speed[i] + pull * off[i];
      off[i] = (off[i] + both * dt) * fade;
      speed[i] = (speed[i] - pull * both * dt) * fade;
      most = Math.max(most, Math.abs(off[i]), Math.abs(speed[i]) / pull);
    }
    if (most < least) this.stop();
    return this.moving;
  }

  stop(): void {
    this.off.fill(0);
    this.speed.fill(0);
    this.moving = false;
  }
}
