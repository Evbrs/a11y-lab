import type { BrowserContext } from 'playwright';
import { ouvre, type Constat } from '../commun.js';

const AIDE = /(\baide\b|contact|\bfaq\b|assistance|support|\bhelp\b|nous écrire|chat|^tel:|^mailto:)/i;

/** Compare plusieurs pages d'un même site : place et ordre de la navigation et de l'aide. */
export async function coherence(ctx: BrowserContext, urls: string[]): Promise<Constat[]> {
  const pages = await Promise.all(
    urls.map(async (url) => {
      const p = await ouvre(ctx, url);
      const r = await p.evaluate(() => {
        const liens = [...document.querySelectorAll<HTMLElement>('a[href],button')]
          .filter((e) => !e.closest('main') && e.checkVisibility())
          .map((e) => ({
            cle: (e.innerText || e.getAttribute('aria-label') || '').trim().toLowerCase(),
            href: e.getAttribute('href') ?? '',
          }));
        const navs = [...document.querySelectorAll<HTMLElement>('nav,[role=navigation]')]
          .filter((e) => e.checkVisibility())
          .map((n, i) => {
            const b = n.getBoundingClientRect();
            return {
              cle: n.getAttribute('aria-label') ?? `navigation ${i + 1}`,
              x: b.x,
              bas: b.y > innerHeight * 0.6,
              y: b.y + scrollY,
              items: [...n.querySelectorAll<HTMLElement>('a[href],button')].map((a) => a.innerText.trim().toLowerCase()),
            };
          });
        return { liens, navs };
      });
      await p.close();
      return { url, ...r };
    }),
  );
  const out: Constat[] = [],
    ref = pages[0]!;
  const inverse = (a: string[], b: string[]): [string, string] | null => {
    const c = a.filter((x) => b.includes(x));
    for (let i = 1; i < c.length; i++) if (b.indexOf(c[i]!) < b.indexOf(c[i - 1]!)) return [c[i - 1]!, c[i]!];
    return null;
  };
  for (const p of pages.slice(1))
    for (const n of ref.navs) {
      const m = p.navs.find((x) => x.cle === n.cle);
      if (!m) continue;
      const inv = inverse(n.items, m.items),
        bouge = Math.abs(n.x - m.x) > 60 || n.bas !== m.bas || (!n.bas && Math.abs(n.y - m.y) > 60);
      out.push({
        test: '12.2.1',
        cible: `${n.cle} sur ${p.url}`,
        verdict: inv || bouge ? 'échec' : 'conforme',
        preuve: inv
          ? `« ${inv[0]} » et « ${inv[1]} » sont inversés par rapport à ${ref.url}`
          : bouge
            ? `la navigation passe de (${Math.round(n.x)}, ${Math.round(n.y)}) à (${Math.round(m.x)}, ${Math.round(m.y)})`
            : 'même place, même ordre',
      });
    }
  const aide = ref.liens.find((l) => AIDE.test(l.cle) || AIDE.test(l.href));
  if (aide)
    for (const p of pages.slice(1)) {
      const cles = p.liens.map((l) => l.cle);
      if (!cles.includes(aide.cle)) continue;
      const autres = ref.liens.map((l) => l.cle).filter((c) => c !== aide.cle && cles.includes(c));
      const avant = (l: string[], c: string) => l.indexOf(c) < l.indexOf(aide.cle);
      const saute = autres.find(
        (c) =>
          avant(
            ref.liens.map((l) => l.cle),
            c,
          ) !== avant(cles, c),
      );
      out.push({
        test: '12.3.2',
        cible: `« ${aide.cle} » sur ${p.url}`,
        verdict: saute ? 'échec' : 'conforme',
        preuve: saute ? `l’aide a changé de côté par rapport à « ${saute} »` : 'même ordre relatif',
      });
    }
  return out;
}
