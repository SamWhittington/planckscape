import { generate } from './generate';

type Kernels = Record<string, (...args: never[]) => unknown>;

/** The kernels of a file as JavaScript that rounds to 32 bits after every operation (in Node). */
export const js32 = <T extends object = Kernels>(file: string): T =>
  new Function(generate(file, 'js32').code)() as T;
