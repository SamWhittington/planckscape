import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Whether the tests have a graphics card: on a Mac they do, here and at GitHub. */
export const HAS_CARD = process.platform === 'darwin';

/** What makes Chromium draw on the real graphics card without a window. */
export const CARD = HAS_CARD ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : [];

/** A home of its own for Firefox, which on a Mac may not find its profile otherwise. */
export function firefoxHome(): Record<string, string> {
  const home = join(tmpdir(), 'planckscape-firefox');
  if (process.platform === 'darwin')
    for (const folder of ['Application Support/Firefox', 'Caches/Firefox'])
      mkdirSync(join(home, 'Library', folder), { recursive: true });
  const env = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== undefined));
  return process.platform === 'darwin'
    ? ({ ...env, HOME: home, CFFIXED_USER_HOME: home } as Record<string, string>)
    : (env as Record<string, string>);
}
