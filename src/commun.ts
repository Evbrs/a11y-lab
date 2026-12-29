import type { BrowserContext, Page } from 'playwright';
import { PNG } from 'pngjs';

export type Verdict = 'échec' | 'conforme' | 'à vérifier';
/** Un constat porte toujours sa preuve : ce qui a été fait, et ce qui a été observé. */
export type Constat = { test: string; verdict: Verdict; cible: string; preuve: string };
export type Sonde = { nom: string; tests: string[]; lance: (ctx: BrowserContext, url: string) => Promise<Constat[]> };

/** Verdict global d'un test : un seul échec suffit ; un doute l'emporte sur une conformité. */
export function bilan(constats: Constat[], test: string): Verdict | 'sans objet' {
  const v = constats.filter((c) => c.test === test).map((c) => c.verdict);
  return v.includes('échec') ? 'échec' : v.includes('à vérifier') ? 'à vérifier' : v.length ? 'conforme' : 'sans objet';
}

export async function ouvre(ctx: BrowserContext, url: string): Promise<Page> {
  const page = await ctx.newPage();
  page.on('dialog', (d) => void d.dismiss().catch(() => {}));
  const r = await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  if (r && r.status() >= 400) throw new Error(`la page répond ${r.status()}`);
  return page;
}

/** Ce qu'une personne perçoit de la page : textes visibles, état des contrôles, adresse. Les classes CSS n'y sont pas. */
export const empreinte = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const vu = (e: Element) => (e as HTMLElement).checkVisibility({ visibilityProperty: true, opacityProperty: true });
    const etats = [
      ...document.querySelectorAll<HTMLInputElement>(
        'input,select,textarea,button,details,dialog,[aria-expanded],[aria-pressed],[aria-checked],[aria-selected]',
      ),
    ].map((e) =>
      [
        e.type === 'password' ? '' : e.value,
        e.checked,
        e.disabled,
        e.hasAttribute('open'),
        vu(e),
        ...['expanded', 'pressed', 'checked', 'selected'].map((a) => e.getAttribute('aria-' + a)),
      ].join(),
    );
    return [location.href, document.title, document.body?.innerText ?? '', document.querySelectorAll('body *').length, ...etats].join('\n');
  });

export const luminance = (r: number, v: number, b: number): number => {
  const f = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(v) + 0.0722 * f(b);
};
export const contraste = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
export const lum = (p: PNG, i: number): number => luminance(p.data[i]!, p.data[i + 1]!, p.data[i + 2]!);
export const photo = async (page: Page, fullPage = false): Promise<PNG> =>
  PNG.sync.read(
    await page
      .screenshot({ fullPage, animations: 'disabled', scale: 'css' })
      .catch(() => page.screenshot({ animations: 'disabled', scale: 'css' })),
  );

/** Nom court et lisible d'un élément, pour les preuves. À utiliser dans la page. */
export const NOMME = `window.__nom = (e) => { if (!e) return 'aucun'; const t = (e.getAttribute('aria-label') || e.innerText || e.value || '').trim().slice(0, 40); return '<' + e.localName + (e.id ? '#' + e.id : '') + '>' + (t ? ' « ' + t + ' »' : ''); };`;
declare global {
  interface Window {
    __nom: (e: Element | null) => string;
    __els: HTMLElement[];
    __fin: HTMLElement[];
  }
}

/** Cherche un contrôle par son nom ; s'il est caché, ouvre un à un les boutons de la page (menus, fenêtres de réglages). */
export async function trouveControles(page: Page, nom: RegExp): Promise<{ sel: string; nom: string; coche: boolean; via?: string }[]> {
  const liste = () =>
    page.evaluate(
      ({ re, SEL }) =>
        [...document.querySelectorAll<HTMLElement>(SEL)]
          .map((e, i) => {
            e.dataset.labI ??= `${i}`;
            return {
              coche: (e as HTMLInputElement).type === 'checkbox' || e.getAttribute('role') === 'switch',
              sel: `[data-lab-i="${e.dataset.labI}"]`,
              vu: e.checkVisibility({ visibilityProperty: true }),
              nom: (
                e.getAttribute('aria-label') ||
                (e as HTMLInputElement).labels?.[0]?.innerText ||
                (/^(button|submit)$/.test((e as HTMLInputElement).type) && (e as HTMLInputElement).value) ||
                e.innerText ||
                e.title ||
                ''
              ).trim(),
            };
          })
          .filter((b) => b.vu && (re === null || new RegExp(re, 'i').test(b.nom))),
      { re: null as string | null, SEL: 'button,[role=button],[role=switch],input[type=button],input[type=checkbox],summary,a[href^="#"]' },
    );
  const tous = await liste(),
    bons = tous.filter((b) => nom.test(b.nom));
  if (bons.length) return bons;
  // Se déconnecter en route ferait auditer la page de connexion.
  for (const b of tous.filter((x) => !/(log ?-?out|sign ?-?out|déconne|deconne|quitter)/i.test(x.nom)).slice(0, 8)) {
    await page
      .locator(b.sel)
      .click({ timeout: 800 })
      .catch(() => {});
    const l = (await liste()).filter((x) => nom.test(x.nom));
    if (l.length) return l.map((x) => ({ ...x, via: b.nom }));
  }
  return [];
}

/** Au-delà de la limite, l'outil le dit au lieu de bloquer toute la série. */
export const limite = <T>(p: Promise<T>, s: number): Promise<T> => {
  let t: NodeJS.Timeout;
  return Promise.race([
    p,
    new Promise<never>((_, non) => {
      t = setTimeout(() => non(new Error(`plus de ${s} s`)), s * 1000);
    }),
  ]).finally(() => clearTimeout(t));
};
/** Traite une liste en gardant au plus `n` tâches en cours. */
export async function parLots<T, R>(l: T[], n: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const r: R[] = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < l.length) {
        const k = i++;
        r[k] = await f(l[k]!);
      }
    }),
  );
  return r;
}
