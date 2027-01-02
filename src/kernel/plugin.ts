import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { generate } from './generate.ts';

const INCLUDE = /^[ \t]*#include "(.+)"[ \t]*$/gm;

/**
 * Shaders as modules. A `.glsl` file may include others and kernels, each once:
 *
 *     #include "../../look/tone.glsl"
 *     #include "../../light/kerr.ts"
 *
 * Of a kernel file it receives the functions whose names it mentions, with all that they use.
 * `import code from './kernel.ts?glsl'` gives every exported kernel of a file, for tests.
 */
export const shaders = (): Plugin => {
  let production = false;
  return {
    name: 'shaders',
    enforce: 'pre',
    configResolved(config) {
      production = config.command === 'build';
    },
    load(id) {
      const [file, query] = id.split('?');
      const kernel = query === 'glsl' && file.endsWith('.ts');
      if (!kernel && !file.endsWith('.glsl')) return;
      const { code, files } = kernel ? generate(file) : assemble(file);
      for (const f of files) this.addWatchFile(f);
      const text = production ? squeeze(code) : code;
      return { code: `export default ${JSON.stringify(text)};`, moduleType: 'js' };
    },
  };
};

/** A shader with its includes in place. */
export function assemble(file: string): { code: string; files: string[] } {
  const seen: string[] = [];
  const kernels: string[] = [];
  const read = (path: string): string => {
    if (seen.includes(path)) return '';
    seen.push(path);
    if (path.endsWith('.ts')) {
      kernels.push(path);
      return '';
    }
    return readFileSync(path, 'utf8').replace(INCLUDE, (_, x: string) =>
      read(resolve(dirname(path), x)),
    );
  };
  const text = read(resolve(file));
  const words = new Set(text.replace(/\/\/.*|\/\*[^]*?\*\//g, '').match(/\w+/g));
  const { code, files } = kernels.length
    ? generate(kernels, 'glsl', (name) => words.has(name))
    : { code: '', files: [] };
  const head = 'precision highp float;\nprecision highp int;\nprecision highp sampler3D;\n';
  return { code: `${head}${code}${text}`, files: [...new Set([...seen, ...files])] };
}

/** Without comments and spare space; lines of the preprocessor stay lines, and `a - -b` stays apart. */
export function squeeze(code: string): string {
  return code
    .replace(/\/\*[^]*?\*\/|\/\/.*/g, '')
    .split('\n')
    .map((l) => l.trim().replace(/\s+/g, ' '))
    .map((l) =>
      l.startsWith('#') ? `\n${l}\n` : l.replace(/ ?([=*/,;(){}<>?:&|]) ?/g, '$1') + ' ',
    )
    .join('')
    .replace(/\n+/g, '\n')
    .replace(/^\n/, '');
}
