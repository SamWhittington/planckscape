import katex from 'katex';
import type { Plugin } from 'vite';

const COLOURS = ['gold', 'blue', 'red', 'green', 'violet', 'white'];

/**
 * Text of the views, written as md`…`, becomes HTML when the tool is built, formulas included, so
 * that nothing has to be typeset in the browser. The language: paragraphs, *stress* or _stress_, **strong**,
 * [text](address), $formula$, and {gold|words} in the colour of what they name; in a formula
 * \gold{…}. An arXiv number in brackets, [2407.07962] or [hep-th/9212035], is a link.
 */
export const prose = (): Plugin => ({
  name: 'prose',
  enforce: 'pre',
  transform(code, id) {
    // Every browser that draws our pictures reads woff2: the other two formats of the fonts go.
    if (/katex\.min\.css$/.test(id))
      return { code: code.replace(/,url\([^)]+\.(?:woff|ttf)\) format\([^)]+\)/g, ''), map: null };
    if (!/\/(view|chapters)\.ts$/.test(id) || !code.includes('md`')) return;
    return {
      code: code.replace(/\bmd`((?:[^`\\]|\\[^])*)`/g, (_, text: string) =>
        JSON.stringify(render(text)),
      ),
      map: null,
    };
  },
});

export function render(text: string): string {
  const formulas: string[] = [];
  const macros = Object.fromEntries(COLOURS.map((c) => [`\\${c}`, `\\htmlClass{c-${c}}{#1}`]));
  const kept = text.replace(/\$([^$]+)\$/g, (_, tex: string) => {
    formulas.push(
      katex.renderToString(tex, {
        macros,
        throwOnError: true,
        strict: (code: string) => (code === 'htmlExtension' ? 'ignore' : 'error'),
        trust: true,
      }),
    );
    return `\uE000${formulas.length - 1}\uE000`;
  });
  const html = kept
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>')
    .replace(
      /\[((?:\d{4}\.\d{4,5})|(?:[a-z-]+\/\d{7}))\]/g,
      '<a href="https://arxiv.org/abs/$1">$1</a>',
    )
    .replace(
      new RegExp(`\\{(${COLOURS.join('|')})\\|([^}]+)\\}`, 'g'),
      '<span class="c-$1">$2</span>',
    )
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    // Prettier writes stress in this way.
    .replace(/(?<![\w/])_([^_]+)_(?!\w)/g, '<em>$1</em>')
    .trim()
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, ' ').trim());
  const whole = html.length > 1 ? html.map((p) => `<p>${p}</p>`).join('') : html[0];
  return whole.replace(/\uE000(\d+)\uE000/g, (_, i: string) => formulas[Number(i)]);
}
