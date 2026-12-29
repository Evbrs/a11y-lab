import type { Browser, BrowserContext } from 'playwright';
import { balisage, type Balisage } from './balisage.js';
import { limite, ouvre, parLots, type Constat } from './commun.js';
import { contexte, type Acces } from './navigateur.js';
import { memeQueVisiteur, renvoyee } from './session.js';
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
  /** L'audit s'est fait avec un compte connecté. */
  connecte: boolean;
  /** Pages qui demandaient de nouveau une connexion à la fin : leurs résultats ne valent rien. */
  sessionPerdue: string[];
};
export type Options = { acces: Acces; version: string; suit?: (fait: number, total: number, quoi: string) => void };

const court = (e: unknown) => String(e instanceof Error ? e.message : e).split('\n')[0]!;

export class Connexion extends Error {}

/** Un site prolonge souvent sa session par un envoi. S'il a été bloqué, la limite de temps vue est peut-être de notre fait. */
const prudent = (c: Constat): Constat =>
  c.verdict === 'échec'
    ? {
        ...c,
        verdict: 'à vérifier',
        preuve: `${c.preuve} ; mais un envoi a été bloqué pendant l’essai, ce qui a pu empêcher la prolongation`,
      }
    : c;

/** Lance toutes les sondes et axe sur chaque page. Une sonde qui échoue est signalée, jamais comptée comme une réussite. */
export async function audite(nav: Browser, adresses: string[], options: Options): Promise<Audit> {
  const constats: ConstatSitue[] = [],
    code: Balisage[] = [],
    nonExamine: string[] = [],
    bloques = new Set<string>();
  const avec = async <T>(f: (ctx: BrowserContext, bloquesIci: Set<string>) => Promise<T>, acces = options.acces): Promise<T> => {
    const ici = new Set<string>(),
      ctx = await contexte(nav, acces, ici);
    try {
      return await f(ctx, ici);
    } finally {
      await ctx.close().catch(() => {});
      for (const b of ici) bloques.add(b);
    }
  };

  /** Une page d'erreur ou de connexion se laisserait auditer sans rien dire de la page demandée. */
  const controle = (url: string) =>
    avec(async (ctx) => {
      const page = await ouvre(ctx, url),
        ailleurs = await renvoyee(page, url);
      if (ailleurs) throw new Connexion(`demande une connexion (renvoie vers ${ailleurs})`);
      if (options.acces.session) {
        const visiteur = () =>
          avec(
            async (c) => {
              const p = await ouvre(c, url);
              await p.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
              return p.evaluate(() => document.body.innerText);
            },
            { ...options.acces, session: null },
          );
        if (await memeQueVisiteur(page, visiteur)) throw new Connexion('demande encore une connexion');
      }
    });
  const pages = (
    await parLots(adresses, 4, async (url) => {
      try {
        await controle(url);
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
        await avec(async (ctx, bloquesIci) => {
          const vus = await limite(s.lance(ctx, page), 100);
          for (const c of vus) constats.push({ ...(s.nom === 'temps' && bloquesIci.size ? prudent(c) : c), page, sonde: s.nom });
        });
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
  const sessionPerdue = options.acces.session
    ? (
        await parLots(pages, 4, (url) =>
          controle(url).then(
            () => null,
            (e: unknown) => (e instanceof Connexion ? url : null),
          ),
        )
      ).filter((u) => u !== null)
    : [];
  return {
    version: options.version,
    date: new Date().toISOString(),
    pages,
    constats,
    balisage: code,
    nonExamine,
    envoisBloques: [...bloques].sort(),
    connecte: Boolean(options.acces.session),
    sessionPerdue,
  };
}
