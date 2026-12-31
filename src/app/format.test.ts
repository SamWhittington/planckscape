import { expect, test } from 'vitest';
import { power, sure, whole } from './format';

test('only the digits that are sure', () => {
  expect(sure(3.14159265, 1e-4)).toBe('3.1416');
  expect(sure(3.14159265, 0.02)).toBe('3.14');
  expect(sure(-0.0001, 0.01)).toBe('0.00');
  expect(sure(-2.5, 0.01)).toBe('−2.50');
  expect(sure(123.456, 5)).toBe('123');
  expect(sure(0.000012345, 1e-9)).toBe('1.2345 · 10⁻⁵');
  expect(sure(NaN, 1)).toBe('–');
});

test('powers of ten, and thousands', () => {
  expect(power(-31400, 3)).toBe('−3.14 · 10⁴');
  expect(whole(1234567)).toBe('1\u202f234\u202f567');
  expect(whole(-12n)).toBe('−12');
  expect(whole(100930n)).toBe('100\u202f930');
});
