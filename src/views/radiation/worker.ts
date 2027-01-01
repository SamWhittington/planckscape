import { serve } from '../../worker/serve';
import { filmOf } from './film';
import type { Grain, Packet } from './kernel';
import { created } from './modes';

/** Energies, over the temperature, at which the curve of a hole is computed. */
export const ENERGIES = Array.from({ length: 27 }, (_, i) => 0.35 + 0.225 * i);

let curve: { key: string; list: number[] } | null = null;
const work = {
  /** The film of a packet, coarse for a first look. */
  film: (packet: Packet, fine: boolean) =>
    fine ? filmOf(packet, 320, 2200) : filmOf(packet, 120, 700),
  /** How many particles the hole makes at each of these energies. */
  curve(grain: Grain, kappa: number): number[] {
    const key = `${grain} ${kappa}`;
    if (curve?.key !== key) curve = { key, list: ENERGIES.map((q) => created(grain, kappa, q, 4)) };
    return curve.list;
  },
};
export type Work = typeof work;
serve(work);
