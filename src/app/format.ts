const HIGH = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const raised = (n: number) =>
  [...String(n)].map((c) => (c === '-' ? '⁻' : HIGH[Number(c)])).join('');

/** A whole number with thin spaces between its thousands. */
export const whole = (n: number | bigint): string =>
  n
    .toString()
    .replace('-', '−')
    .replace(/\B(?=(\d{3})+$)/g, '\u202f');

/** A number with only the digits that are sure, given the size of its error. */
export function sure(x: number, error: number): string {
  if (!Number.isFinite(x)) return '–';
  const digits = Math.max(0, Math.min(12, Math.ceil(-Math.log10(2 * Math.max(error, 1e-300)))));
  const size = Math.abs(x);
  if (size > error && (size < 1e-3 || size >= 1e7))
    return power(x, Math.max(1, digits + Math.floor(Math.log10(size)) + 1));
  const text = x.toFixed(digits);
  return (Number(text) === 0 ? text.replace('-', '') : text).replace('-', '−');
}

/** A number by powers of ten: 3.2 · 10⁻⁵. */
export function power(x: number, digits = 2): string {
  const [m, e] = x.toExponential(Math.max(0, Math.min(12, digits - 1))).split('e');
  return `${m.replace('-', '−')} · 10${raised(Number(e))}`;
}
