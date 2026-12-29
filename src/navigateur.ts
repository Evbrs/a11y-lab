import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { chromium, type Browser, type BrowserContext } from 'playwright';

/** Lance Chromium ; au premier usage, le télécharge. */
export async function lanceNavigateur(dit: (m: string) => void): Promise<Browser> {
  try {
    return await chromium.launch();
  } catch (e) {
    if (!/Executable doesn't exist/i.test(String(e))) throw e;
  }
  dit('Premier lancement : téléchargement du navigateur Chromium…');
  const cli = join(dirname(createRequire(import.meta.url).resolve('playwright/package.json')), 'cli.js');
  const r = spawnSync(process.execPath, [cli, 'install', 'chromium', '--only-shell'], { stdio: ['ignore', 2, 2] });
  if (r.status !== 0) throw new Error('le téléchargement de Chromium a échoué. Essaie : npx playwright install chromium');
  return chromium.launch();
}

const LECTURE = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Les sondes cliquent partout : sans accord explicite, rien de ce qu'elles déclenchent ne peut écrire sur le serveur. */
export async function contexte(nav: Browser, options: { envois: boolean; bloques: Set<string> }): Promise<BrowserContext> {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 720 }, locale: 'fr-FR', serviceWorkers: 'block' });
  if (!options.envois)
    await ctx.route('**/*', (route) => {
      const r = route.request();
      if (LECTURE.has(r.method())) return route.fallback();
      const u = new URL(r.url());
      options.bloques.add(`${r.method()} ${u.origin}${u.pathname}`);
      return route.abort('blockedbyclient');
    });
  return ctx;
}
