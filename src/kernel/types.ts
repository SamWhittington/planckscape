/** An integer: a loop counter, an index. Every other number of a kernel is a float on the card. */
export type Int = number;
export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];
export type Vec4 = readonly [number, number, number, number];

/**
 * A list of vectors that a kernel reads: on the card a uniform array of this length, set by the
 * picture; here an array that the caller fills.
 */
export const table = (_length: number): Vec4[] => [];
