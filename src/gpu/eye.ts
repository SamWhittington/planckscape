import { Matrix3, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import type { Frame } from './stage';

type Place = Vector3 | readonly [number, number, number];
const vector = (p: Place) => (p instanceof Vector3 ? p : new Vector3(...p));

/**
 * The eye of a picture in space: it circles a target at the azimuth, elevation and distance of the
 * control `camera`, with z upwards. The same eye serves rays (eye.glsl), bodies and the hand.
 */
export class Eye {
  readonly place = new Vector3(0, 0, 1);
  /** To the right, up and ahead, as the columns of a matrix. */
  readonly axes = new Matrix3();
  readonly right = new Vector3();
  readonly up = new Vector3();
  readonly ahead = new Vector3();
  distance = 1;
  private readonly lens = new PerspectiveCamera();
  /** For eye.glsl. */
  readonly uniforms: {
    eyePlace: { value: Vector3 };
    eyeAxes: { value: Matrix3 };
    eyeWide: { value: number };
  };

  constructor(
    /** Tangent of half the angle that the picture shows. */
    readonly wide = 0.3,
    readonly target = new Vector3(),
  ) {
    this.uniforms = {
      eyePlace: { value: this.place },
      eyeAxes: { value: this.axes },
      eyeWide: { value: wide },
    };
  }

  turn([azimuth, elevation, distance]: readonly number[]): void {
    const c = Math.cos(elevation);
    this.distance = distance;
    this.ahead.set(-c * Math.cos(azimuth), -c * Math.sin(azimuth), -Math.sin(elevation));
    this.right.set(-Math.sin(azimuth), Math.cos(azimuth), 0);
    this.up.crossVectors(this.right, this.ahead);
    this.place.copy(this.target).addScaledVector(this.ahead, -distance);
    const [r, u, a] = [this.right, this.up, this.ahead];
    this.axes.set(r.x, u.x, a.x, r.y, u.y, a.y, r.z, u.z, a.z);
  }

  /** Where a place in space appears in the picture, and how far ahead it is. */
  project(p: Place): { x: number; y: number; depth: number } {
    const d = vector(p).clone().sub(this.place);
    const depth = d.dot(this.ahead);
    const k = 1 / (depth * this.wide);
    return { x: d.dot(this.right) * k, y: d.dot(this.up) * k, depth };
  }

  /** The direction in which a place of the picture is seen. */
  ray(at: { x: number; y: number }): Vector3 {
    return this.ahead
      .clone()
      .addScaledVector(this.right, at.x * this.wide)
      .addScaledVector(this.up, at.y * this.wide)
      .normalize();
  }

  /**
   * The place in space under a place of the picture, in the plane through p that faces the eye, or
   * that has the normal given: so a thing follows the hand.
   */
  onto(at: { x: number; y: number }, p: Place, normal: Vector3 = this.ahead): Vector3 {
    const d = this.ray(at);
    const t = vector(p).clone().sub(this.place).dot(normal) / d.dot(normal);
    return this.place.clone().addScaledVector(d, t);
  }

  /** The index of the thing nearest to a place of the picture, if it is within reach of the hand. */
  nearest(at: { x: number; y: number }, places: readonly Place[], reach = 0.09): number {
    let best = -1;
    let least = reach;
    places.forEach((p, i) => {
      const { x, y, depth } = this.project(p);
      const d = Math.hypot(x - at.x, y - at.y);
      if (depth > 0 && d < least) [best, least] = [i, d];
    });
    return best;
  }

  /** The same eye as a camera for bodies, for this sample of the picture. */
  camera(frame: Frame, near = this.distance * 0.02, far = this.distance * 20): PerspectiveCamera {
    const { lens, width, height } = frame;
    const scale = 2 / (this.wide * lens.z);
    const [k, m] = [-(far + near) / (far - near), (-2 * far * near) / (far - near)];
    // prettier-ignore
    this.lens.projectionMatrix.set(
      scale / width, 0, 1 - (2 * lens.x) / width, 0,
      0, scale / height, 1 - (2 * lens.y) / height, 0,
      0, 0, k, m,
      0, 0, -1, 0,
    );
    this.lens.projectionMatrixInverse.copy(this.lens.projectionMatrix).invert();
    const back = this.ahead.clone().negate();
    this.lens.matrixWorld
      .copy(new Matrix4().makeBasis(this.right, this.up, back))
      .setPosition(this.place);
    this.lens.matrixWorldInverse.copy(this.lens.matrixWorld).invert();
    this.lens.matrixAutoUpdate = this.lens.matrixWorldAutoUpdate = false;
    return this.lens;
  }
}
