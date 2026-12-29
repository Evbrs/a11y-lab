import type { BrowserContext } from 'playwright';
import { Connexion } from './audit.js';
import { ouvre } from './commun.js';
import { renvoyee } from './session.js';

const FICHIER = /\.(pdf|zip|docx?|xlsx?|pptx?|csv|ics|xml|rss|json|txt|jpe?g|png|gif|svg|webp|avif|mp[34]|webm|dmg|exe)$/i;
/** Suivre ces liens peut agir (se déconnecter, supprimer, acheter) : on ne les choisit jamais tout seul. */
const RISQUE = /(log-?out|sign-?out|deconnexion|déconnexion|delete|supprim|remove|unsubscribe|desabonn|add-to-cart|ajout-panier)/i;
/** Pages demandées dans l'échantillon d'un audit RGAA, quand elles existent. */
const UTILES = [
  /contact/i,
  /accessibilit/i,
  /(mentions|legal)/i,
  /(plan-du-site|sitemap)/i,
  /(aide|help|faq)/i,
  /(connexion|login|sign-?in|compte)/i,
  /(recherche|search)/i,
];

/** Trie les liens : pages utiles à un audit d'abord, puis une page par rubrique pour varier les gabarits. */
export function choisit(depart: string, liens: string[], nombre: number): string[] {
  const base = new URL(depart);
  const cle = (u: URL) => u.origin + u.pathname.replace(/\/$/, '');
  const vues = new Set([cle(base)]);
  const candidats: URL[] = [];
  for (const lien of liens) {
    if (!URL.canParse(lien, depart)) continue;
    const u = new URL(lien, depart);
    let chemin = u.pathname;
    try {
      chemin = decodeURIComponent(chemin);
    } catch {
      /* adresse mal encodée : on garde la version brute */
    }
    if (u.origin !== base.origin || FICHIER.test(chemin) || RISQUE.test(chemin + u.search) || vues.has(cle(u))) continue;
    vues.add(cle(u));
    u.hash = '';
    u.search = '';
    candidats.push(u);
  }
  const choix: URL[] = [];
  const prend = (u: URL | undefined) => {
    if (u && !choix.includes(u)) choix.push(u);
  };
  for (const re of UTILES) prend(candidats.find((u) => re.test(u.pathname)));
  const rubriques = new Set<string>();
  for (const u of candidats) {
    const r = u.pathname.split('/')[1] ?? '';
    if (!rubriques.has(r)) {
      rubriques.add(r);
      prend(u);
    }
  }
  candidats.forEach(prend);
  return [depart, ...choix.map(String)].slice(0, nombre);
}

export async function trouvePages(ctx: BrowserContext, depart: string, nombre: number): Promise<string[]> {
  const page = await ouvre(ctx, depart);
  try {
    const ailleurs = await renvoyee(page, depart);
    if (ailleurs) throw new Connexion(ailleurs);
    if (nombre <= 1) return [depart];
    return choisit(
      page.url(),
      await page.evaluate(() => [...document.querySelectorAll<HTMLAnchorElement>('a[href]')].map((a) => a.href)),
      nombre,
    );
  } finally {
    await page.close();
  }
}
