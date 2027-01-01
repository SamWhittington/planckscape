import type { Control, Controls, State, StateOf } from './view';

type Listener<S> = (state: S, changed: ReadonlySet<keyof S>) => void;

/** The state of the view that is shown: changed by the panel, by the picture and by the address. */
export class Store<S extends object> {
  private listeners = new Set<Listener<S>>();

  constructor(
    private state: S,
    /** Makes of a state that was asked for one that can be; the one before is given too. */
    private readonly repair: (state: S, before: S) => S = (s) => s,
  ) {}

  get = (): S => this.state;

  set(patch: Partial<S>): void {
    const next = this.repair({ ...this.state, ...patch }, this.state);
    const changed = new Set(
      (Object.keys(next) as (keyof S)[]).filter((k) => !same(next[k], this.state[k])),
    );
    if (!changed.size) return;
    this.state = next;
    for (const f of [...this.listeners]) f(next, changed);
  }

  subscribe = (f: Listener<S>): (() => void) => {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  };
}

const same = (a: unknown, b: unknown): boolean =>
  Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((x, i) => x === b[i])
    : a === b;

/** A value that the control allows, the nearest to this one; nothing if it is none at all. */
export function allowed(c: Control, value: State[string]): State[string] | undefined {
  const clamp = (x: number, [min, max]: readonly [number, number]) =>
    Math.min(max, Math.max(min, x));
  if (c.kind === 'slider')
    return Number.isFinite(value) ? clamp(value as number, [c.min, c.max]) : undefined;
  if (c.kind !== 'numbers') return value;
  const list = value as readonly number[];
  const fits = list.length >= c.count[0] && list.length <= c.count[1];
  if (!fits || !list.every(Number.isFinite)) return undefined;
  return list.map((x, i) => clamp(x, c.limits[Math.min(i, c.limits.length - 1)]));
}

/**
 * The state of a view, which no hand, key or button takes beyond what its controls allow: a thing that is
 * pulled further stays at the border, and what is no number leaves things as they were.
 */
export const keeper = <C extends Controls>(
  { controls, repair = (s) => s }: { controls: C; repair?: (state: StateOf<C>) => StateOf<C> },
  start: StateOf<C>,
): Store<StateOf<C>> =>
  new Store(repair(start), (state, before) => {
    const kept = Object.entries(controls).map(([k, c]) => [
      k,
      allowed(c, (state as State)[k]) ?? (before as State)[k],
    ]);
    return repair(Object.fromEntries(kept) as StateOf<C>);
  });

/** The state in which a view opens. */
export const initial = <C extends Controls>(controls: C): StateOf<C> =>
  Object.fromEntries(Object.entries(controls).map(([k, c]) => [k, c.value])) as StateOf<C>;
