import { allowed } from './store';
import type { Control, Controls, State } from './view';

/**
 * A view and its state as the last part of the address: #/black-hole?spin=0.7&disc=thin. Only what
 * differs from the state in which the view opens is written.
 */
export function toAddress(view: string, controls: Controls, state: State): string {
  const parts = Object.entries(controls).flatMap(([name, c]) => {
    const digits = c.kind === 'numbers' ? c.digits : undefined;
    const text = write(state[name], digits);
    return text === write(c.value, digits) ? [] : [`${name}=${text}`];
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
const short = (x: number, digits: number) => String(Number(x.toPrecision(digits)));
const write = (v: State[string], digits = 5): string =>
  typeof v === 'number'
    ? short(v, 9)
    : typeof v === 'object'
      ? v.map((x) => short(x, digits)).join(',')
      : typeof v === 'boolean'
        ? v
          ? 'yes'
          : 'no'
        : v;

function read(c: Control, text: string | undefined): State[string] | undefined {
  if (text === undefined || text === '') return undefined;
  switch (c.kind) {
    case 'slider':
      return allowed(c, Number(text));
    case 'choice':
      return Object.hasOwn(c.options, text) ? text : undefined;
    case 'toggle':
      return text === 'yes' ? true : text === 'no' ? false : undefined;
    case 'numbers':
      return allowed(c, text.split(',').map(Number));
  }
}
