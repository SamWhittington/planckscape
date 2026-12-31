import { expect, test } from 'vitest';
import { render } from './prose';

test('one paragraph stays inline, more become paragraphs', () => {
  expect(render('a *b* **c**')).toBe('a <em>b</em> <strong>c</strong>');
  expect(render('a _b\nc_ d_e_f')).toBe('a <em>b c</em> d_e_f');
  expect(render('\n  one\n  line\n\n  two\n')).toBe('<p>one line</p><p>two</p>');
});

test('links, arXiv numbers, colours, and characters of HTML', () => {
  expect(render('[here](https://a.b/c)')).toBe('<a href="https://a.b/c">here</a>');
  expect(render('see [2407.07962], [hep-th/9212035]')).toBe(
    'see <a href="https://arxiv.org/abs/2407.07962">2407.07962</a>, <a href="https://arxiv.org/abs/hep-th/9212035">hep-th/9212035</a>',
  );
  expect(render('{gold|the ring}')).toBe('<span class="c-gold">the ring</span>');
  expect(render('a < b & c')).toBe('a &lt; b &amp; c');
});

test('formulas are typeset, with colours, and stars in them are no stress', () => {
  const html = render('$\\gold{r} * a * b$');
  expect(html).toContain('class="enclosing c-gold"');
  expect(html).toContain('<math');
  expect(html).not.toContain('<em>');
});

test('a formula with a mistake stops the build', () => {
  expect(() => render('$\\frac{1$')).toThrow();
  expect(() => render('$\\nosuch$')).toThrow();
});
