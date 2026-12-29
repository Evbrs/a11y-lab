import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import type { Browser, BrowserContext, Page } from 'playwright';

type Etat = Awaited<ReturnType<BrowserContext['storageState']>>;
/** Une session ouverte par la personne elle-même. Elle vaut un mot de passe : jamais affichée, jamais dans un rapport. */
export type Session = { depart: string; etat: Etat; onglet: Record<string, Record<string, string>> };

const CONNEXION = /(log-?in|sign-?in|connexion|authentif|\bauth\b|\bsso\b|oauth|\bcas\b)/i;
const SECRET = /(token|code|state|session|ticket|nonce|jwt|key)/i;

/** Adresse sans les jetons que certains sites y laissent après une connexion : elle finira dans le rapport. */
export function propre(adresse: string): string {
  const u = new URL(adresse);
  for (const cle of [...u.searchParams.keys()]) if (SECRET.test(cle)) u.searchParams.delete(cle);
  if (/[=&]/.test(u.hash) && SECRET.test(u.hash)) u.hash = '';
  return u.href;
}

/** Ouvre la page dans une fenêtre visible, laisse la personne se connecter, puis garde sa session. */
export async function connecte(nav: Browser, url: string, fini: (page: Page, arret: AbortSignal) => Promise<void>): Promise<Session> {
  const ctx = await nav.newContext({ viewport: null, locale: 'fr-FR' });
  const onglet: Session['onglet'] = {};
  let depart = url;
  const arret = new AbortController();
  try {
    const page = await ctx.newPage();
    // Relevé régulier : si la fenêtre est fermée, on sait encore où la personne en était.
    const releve = async () => {
      const derniere = ctx.pages().at(-1);
      for (const p of ctx.pages()) {
        const r = await p
          .evaluate(() => ({ origine: location.origin, contenu: { ...sessionStorage }, url: location.href }))
          .catch(() => null);
        if (!r || !/^https?:/.test(r.url)) continue;
        onglet[r.origine] = r.contenu as Record<string, string>;
        if (p === derniere) depart = r.url;
      }
    };
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    let ouvert = true;
    const boucle = (async () => {
      while (ouvert && ctx.pages().length) {
        await releve();
        await new Promise((r) => setTimeout(r, 500));
      }
    })();
    await Promise.race([fini(page, arret.signal), boucle]);
    ouvert = false;
    await releve();
    const etat = await ctx.storageState({ indexedDB: true }).catch(() => {
      throw new Error('la fenêtre a été fermée trop tôt pour garder la session. Recommence, puis appuie sur Entrée dans le terminal.');
    });
    return { depart: propre(depart), etat, onglet };
  } finally {
    arret.abort();
    await ctx.close().catch(() => {});
  }
}

export function enregistre(session: Session, fichier: string): void {
  writeFileSync(fichier, JSON.stringify(session), { mode: 0o600 });
  chmodSync(fichier, 0o600); // le mode ci-dessus est ignoré si le fichier existe déjà
}

export function relis(fichier: string): Session {
  let s: Partial<Session>;
  try {
    s = JSON.parse(readFileSync(fichier, 'utf8')) as Partial<Session>;
  } catch {
    throw new Error(`le fichier de session ${fichier} est absent ou illisible`);
  }
  if (typeof s.depart !== 'string' || !Array.isArray(s.etat?.cookies) || !Array.isArray(s.etat.origins) || typeof s.onglet !== 'object')
    throw new Error(`${fichier} n’est pas une session enregistrée par a11y-lab`);
  return s as Session;
}

/** Remet le stockage propre à l'onglet, que le navigateur ne sait pas restaurer seul. Une seule fois : la page peut ensuite le vider. */
export const remetOnglet = (ctx: BrowserContext, session: Session): Promise<unknown> =>
  ctx.addInitScript((tout) => {
    const mien = tout[location.origin];
    if (!mien || window !== window.top || sessionStorage.getItem('__a11y_lab')) return;
    for (const [k, v] of Object.entries(mien)) sessionStorage.setItem(k, v);
    sessionStorage.setItem('__a11y_lab', '1');
  }, session.onglet);

const motDePasse = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll<HTMLElement>('input[type=password]')].some((e) => e.checkVisibility()));

/** La page demandée est-elle remplacée par une demande de connexion ? Renvoie où l'on a atterri, sinon null. */
export async function renvoyee(page: Page, demandee: string): Promise<string | null> {
  await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
  const ici = new URL(page.url()),
    la = new URL(demandee);
  const nom = (u: URL) => u.host.replace(/^www\./, '') + u.pathname.replace(/\/$/, '');
  if (nom(ici) === nom(la)) return null;
  const parle = CONNEXION.test(ici.host + ici.pathname) && !CONNEXION.test(la.host + la.pathname);
  return parle || (await motDePasse(page)) ? ici.origin + ici.pathname : null;
}

/** Certains sites montrent la connexion sans changer d'adresse : on compare alors avec ce que voit un visiteur non connecté. */
export async function memeQueVisiteur(page: Page, anonyme: () => Promise<string>): Promise<boolean> {
  return (await motDePasse(page)) && (await page.evaluate(() => document.body.innerText)) === (await anonyme());
}
