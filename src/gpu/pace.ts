/** The picture counts as at rest when no frame was asked for during this time (ms). */
export const STILL_MS = 140;
/** Without a card what follows costs so much that a hand which holds something is waited for longer (ms). */
export const HELD_MS = 1000;
/** What a frame may cost while the picture moves, and when it is at rest (ms). */
const MOVING_MS = 14;
const REST_MS = 260;
/** Down to this scale an enlarged picture looks sharp; below it a slower one is better than a blurred one (ms). */
const SHARP = 0.64;
const SLOW_MS = 30;
/** Spare time goes into more samples of the same moment, up to so many, and this share of the time between frames. */
const MOST = 4;
const SPARE = 0.45;
/** One frame longer than this (ms) says nothing: the page was hidden, or did something else. */
const PAUSE_MS = 480;
/** A frame later than this (ms) is late, and one sooner than this on time. */
const LATE_MS = 21;
const ON_TIME_MS = 19;
/** So many late frames in a row are no accident … */
const RUN = 3;
/** … nor are scattered ones, once more than about one in eighteen: a count of them that fades. */
const FADE = 0.97;
const OFTEN = 2.4;
/** The card is timed again after so many frames; each time that this changes nothing, after twice as many. */
const PATIENCE = 40;
const LONGEST = 640;
/** For a sharper picture this share of the time must do, so that it does not go to and fro. */
const WARY = 0.8;
/** A change of resolution costs a few late frames itself, which do not count; nor do those while a picture starts (ms). */
const SETTLE_MS = 66;
const START_MS = 330;
/** Steps of resolution, as fractions of the full one along each side. */
const SCALES = [1, 0.9, 0.8, 0.71, SHARP, 0.57, 0.5, 0.4, 0.3, 0.22];
const LEAST = SCALES[SCALES.length - 1];

/** What a sample costs the card (ms): at any size, and on top of it at full resolution. */
export interface Cost {
  fixed: number;
  area: number;
}
const price = ({ fixed, area }: Cost, scale: number) => fixed + area * scale * scale;

/**
 * Chooses the resolution of a picture while it moves, and how many samples a frame has. On a machine
 * with a graphics card it starts at the full one, and pictures at rest always have that. It is watched
 * how soon the browser offers the next frame after one is drawn. Where frames come late, the card is
 * timed: only if it is the card that is slow are there fewer pixels, for where the page itself is slow
 * they would blur the picture and gain nothing. On a machine that draws by software a small frame,
 * timed, sets both resolutions, as a frame's cost goes as the number of pixels; what a picture has at
 * rest then holds until the next calibration, so that it comes back the same.
 */
export class Pace {
  /** The scale at which the cost is measured where no card draws. */
  static readonly PROBE = LEAST;
  calibrated = false;
  /** The scales while the picture moves and when it is at rest. */
  moving = 1;
  still = 1;
  /** Samples of one moment in a frame of a picture that moves. */
  samples = 1;
  /** Whether the card should be timed with the next frame; and whether that is because frames come late. */
  doubtful = false;
  private slow = false;
  private late = 0;
  private onTime = 0;
  private often = 0;
  private pauses = 0;
  private settling = 0;
  private patience = PATIENCE;
  /** Frames since the card was last timed, or since more was asked of it than it could do. */
  private since = Infinity;
  /** The least time between two frames that this screen has shown (ms). */
  private beat = 1000 / 60;

  /** Start afresh: with software, where a frame at the PROBE scale took `ms`, or a graphics card. */
  calibrate(ms = 0): void {
    const cost = { fixed: 0, area: ms / Pace.PROBE ** 2 };
    this.moving = fit(cost);
    this.still = Math.max(this.moving, SCALES.find((s) => price(cost, s) <= REST_MS) ?? LEAST);
    this.samples = 1;
    this.calibrated = true;
    this.patience = PATIENCE;
    this.since = Infinity;
    this.doubtful = this.slow = false;
    this.settle(START_MS);
  }

  reset(): void {
    this.calibrated = false;
  }

  /**
   * A frame was drawn while the picture moved, and the browser offered the next one `gap` ms later,
   * whether or not anything asked for it. (The time between frames that are drawn would not do: it
   * is also long where the pointer moves only now and then.)
   */
  took(gap: number): void {
    this.since++;
    this.pauses = gap > PAUSE_MS ? this.pauses + 1 : 0;
    if (this.pauses === 1) return;
    this.settling -= gap;
    if (this.settling > 0) return;
    if (gap > 4) this.beat = Math.min(this.beat, gap);
    this.often *= FADE;
    if (gap > LATE_MS) {
      this.onTime = 0;
      this.late++;
      this.often++;
      if (this.late < RUN && this.often < OFTEN) return;
      if (this.samples > 1) {
        // They were a luxury.
        this.samples = 1;
        this.patience = Math.min(4 * this.patience, LONGEST);
        this.since = 0;
        this.settle();
      } else if (this.moving > LEAST && this.since >= this.patience)
        this.doubtful = this.slow = true;
    } else {
      this.late = 0;
      if (gap < ON_TIME_MS) this.onTime++;
      const best = this.moving >= this.still && this.samples === MOST;
      if (!best && Math.min(this.onTime, this.since) >= this.patience) this.doubtful = true;
    }
  }

  /** The card was timed. */
  measured(cost: Cost): void {
    const before = [this.moving, this.samples];
    if (this.slow) this.moving = Math.min(this.moving, fit(cost));
    else {
      // A card that has little to do takes longer over it: as long as frames are on time, nothing is taken away.
      const wary = fit({ fixed: cost.fixed / WARY, area: cost.area / WARY });
      this.moving = Math.min(this.still, Math.max(this.moving, wary));
      const spare = Math.floor((SPARE * this.beat) / Math.max(price(cost, this.moving), 1e-3));
      this.samples = this.moving < 1 ? 1 : Math.max(1, Math.min(MOST, spare));
    }
    const same = this.moving === before[0] && this.samples === before[1];
    this.patience = same ? Math.min(2 * this.patience, LONGEST) : PATIENCE;
    this.since = 0;
    this.doubtful = this.slow = false;
    this.settle();
  }

  private settle(ms = SETTLE_MS): void {
    this.settling = ms;
    this.late = 0;
    this.onTime = 0;
    this.often = 0;
  }
}

/** The largest scale at which a frame is in time; or one that is still sharp, if it is not much too late. */
function fit(cost: Cost): number {
  const within = (ms: number, most: number) =>
    SCALES.find((s) => s <= most && price(cost, s) <= ms);
  const good = within(MOVING_MS, 1);
  if (good && good >= SHARP) return good;
  // What costs as much at any size is no reason for a small one.
  return within(Math.max(SLOW_MS, 1.25 * cost.fixed), SHARP) ?? LEAST;
}
