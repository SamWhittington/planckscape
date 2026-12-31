import type { Control, Controls, State } from './view';

/**
 * A view and its state as the last part of the address: #/black-hole?spin=0.7&disc=thin. Only what
 * differs from the state in which the view opens is written.
 */
export function toAddress(view: string, controls: Controls, state: State): string {
  const parts = Object.entries(controls).flatMap(([name, c]) => {
    const text = write(state[name]);
    return text === write(c.value) ? [] : [`${name}=${text}`];
  });
  return `#/${view}${parts.length ? `?${parts.join('&')}` : ''}`;
}

/** The view that an address names, and the text of its state. */
export function fromAddress(hash: string): { view: string; query: string } {
  const [, view = '', query = ''] = /^#\/?([\w-]*)\??(.*)$/.exec(hash) ?? [];
  return { view, query };
}

/** The state that an address describes. What makes no sense there is as if it had not been written. */
export function readState(controls: Controls, query: string): State {
  const given = new Map(query.split('&').map((p) => p.split('=', 2) as [string, string]));
  return Object.fromEntries(
    Object.entries(controls).map(([name, c]) => [name, read(c, given.get(name)) ?? c.value]),
  );
}

/** A slider may stand at an exact value; what the hand has moved is not so exact. */
const short = (x: number, digits = 5) => String(Number(x.toPrecision(digits)));
const write = (v: State[string]): string =>
  typeof v === 'number'
    ? short(v, 9)
    : typeof v === 'object'
      ? v.map((x) => short(x)).join(',')
      : typeof v === 'boolean'
        ? v
          ? 'yes'
          : 'no'
        : v;

const clamp = (x: number, [min, max]: readonly [number, number]) => Math.min(max, Math.max(min, x));

function read(c: Control, text: string | undefined): State[string] | undefined {
  if (text === undefined || text === '') return undefined;
  switch (c.kind) {
    case 'slider': {
      const x = Number(text);
      return Number.isFinite(x) ? clamp(x, [c.min, c.max]) : undefined;
    }
    case 'choice':
      return Object.hasOwn(c.options, text) ? text : undefined;
    case 'toggle':
      return text === 'yes' ? true : text === 'no' ? false : undefined;
    case 'numbers': {
      const list = text.split(',').map(Number);
      const fits = list.length >= c.count[0] && list.length <= c.count[1];
      if (!fits || !list.every(Number.isFinite)) return undefined;
      return list.map((x, i) => clamp(x, c.limits[Math.min(i, c.limits.length - 1)]));
    }
  }
}
