import type { Controls, StateOf } from './view';

type Listener<S> = (state: S, changed: ReadonlySet<keyof S>) => void;

/** The state of the view that is shown: changed by the panel, by the picture and by the address. */
export class Store<S extends object> {
  private listeners = new Set<Listener<S>>();

  constructor(
    private state: S,
    private readonly repair: (state: S) => S = (s) => s,
  ) {}

  get = (): S => this.state;

  set(patch: Partial<S>): void {
    const next = this.repair({ ...this.state, ...patch });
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

/** The state in which a view opens. */
export const initial = <C extends Controls>(controls: C): StateOf<C> =>
  Object.fromEntries(Object.entries(controls).map(([k, c]) => [k, c.value])) as StateOf<C>;
