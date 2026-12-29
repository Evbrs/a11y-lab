import { AxeBuilder } from '@axe-core/playwright';
import type { BrowserContext } from 'playwright';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { ouvre } from '../commun.js';
/** Copie locale des pages du W3C : mesures rejouables, et pas de requêtes répétées chez eux. */
export async function cache(ctx: BrowserContext): Promise<void> {
  mkdirSync('act/cache', { recursive: true });
  await ctx.route('https://www.w3.org/**', async (r) => {
    const f = 'act/cache/' + createHash('sha1').update(r.request().url()).digest('hex');
    if (!existsSync(f)) {
      const x = await r.fetch().catch(() => null);
      if (!x) return r.abort();
      if (x.status() >= 500 || x.status() === 429) return r.fulfill({ response: x });
      writeFileSync(f + '.type', `${x.status()} ${x.headers()['content-type'] ?? ''}`);
      writeFileSync(f, await x.body());
    }
    const [, st, ct] = /^(\d+) (.*)$/.exec(readFileSync(f + '.type', 'utf8'))!;
    return r.fulfill({ status: Number(st), contentType: ct!, body: readFileSync(f) });
  });
}
/** axe compte comme « trouvé » dès qu'une règle liée au même critère WCAG se déclenche. */
export async function axe(ctx: BrowserContext, url: string, sc: string): Promise<'échec' | 'à vérifier' | 'rien'> {
  const page = await ouvre(ctx, url),
    tag = 'wcag' + sc.replaceAll('.', '');
  try {
    const r = await new AxeBuilder({ page }).options({ runOnly: { type: 'tag', values: [tag] }, rules: {} }).analyze();
    return r.violations.length ? 'échec' : r.incomplete.length ? 'à vérifier' : 'rien';
  } catch {
    return 'rien';
  } finally {
    await page.close();
  }
}
