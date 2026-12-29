import type { Browser } from 'playwright';
import { balisage, type Balisage } from './balisage.js';
import { limite, ouvre, parLots, type Constat } from './commun.js';
import { contexte } from './navigateur.js';
import { coherence } from './sondes/coherence.js';
import { SONDES } from './sondes/index.js';

export type ConstatSitue = Constat & { page: string; sonde: string };
export type Audit = {
  version: string;
  date: string;
  pages: string[];
  constats: ConstatSitue[];
  balisage: Balisage[];
  nonExamine: string[];
  envoisBloques: string[];
};
export type Options = { envois: boolean; version: string; suit?: (fait: number, total: number, quoi: string) => void };

const court = (e: unknown) => String(e instanceof Error ? e.message : e).split('\n')[0]!;

/** Lance toutes les sondes et axe sur chaque page. Une sonde qui échoue est signalée, jamais comptée comme une réussite. */
export async function audite(nav: Browser, adresses: string[], options: Options): Promise<Audit> {
  const constats: ConstatSitue[] = [],
    code: Balisage[] = [],
    nonExamine: string[] = [],
    bloques = new Set<string>();
  const avec = async <T>(f: (ctx: Awaited<ReturnType<typeof contexte>>) => Promise<T>): Promise<T> => {
    const ctx = await contexte(nav, { envois: options.envois, bloques });
    try {
      return await f(ctx);
    } finally {
      await ctx.close().catch(() => {});
    }
  };

  // Une page d'erreur se laisserait auditer sans rien dire du site.
  const pages = (
    await parLots(adresses, 4, async (url) => {
      try {
        await avec(async (ctx) => {
          await ouvre(ctx, url);
        });
        return url;
      } catch (e) {
        nonExamine.push(`${url} : ${court(e)}`);
        return null;
      }
    })
  ).filter((u) => u !== null);

  const taches: { quoi: string; lance: () => Promise<void> }[] = pages.flatMap((page) => [
    {
      quoi: `code de ${page}`,
      lance: async () => {
        code.push(...(await avec((ctx) => limite(balisage(ctx, page), 60))));
      },
    },
    ...SONDES.map((s) => ({
      quoi: `${s.nom} sur ${page}`,
      lance: async () => {
        for (const c of await avec((ctx) => limite(s.lance(ctx, page), 100))) constats.push({ ...c, page, sonde: s.nom });
      },
    })),
  ]);
  if (pages.length > 1)
    taches.push({
      quoi: 'cohérence entre les pages',
      lance: async () => {
        for (const c of await avec((ctx) => limite(coherence(ctx, pages), 60)))
          constats.push({ ...c, page: 'ensemble des pages', sonde: 'cohérence' });
      },
    });
  let fait = 0;
  await parLots(taches, 4, async (t) => {
    try {
      await t.lance();
    } catch (e) {
      nonExamine.push(`${t.quoi} : ${court(e)}`);
    }
    options.suit?.(++fait, taches.length, t.quoi);
  });
  return {
    version: options.version,
    date: new Date().toISOString(),
    pages,
    constats,
    balisage: code,
    nonExamine,
    envoisBloques: [...bloques].sort(),
  };
}
