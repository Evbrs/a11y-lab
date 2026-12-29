import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { chromium, type Browser, type BrowserContext, type Request } from 'playwright';
import { remetOnglet, type Session } from './session.js';

function telecharge(...options: string[]): void {
  const cli = join(dirname(createRequire(import.meta.url).resolve('playwright/package.json')), 'cli.js');
  const r = spawnSync(process.execPath, [cli, 'install', 'chromium', ...options], { stdio: ['ignore', 2, 2] });
  if (r.status !== 0) throw new Error('le téléchargement de Chromium a échoué. Essaie : npx playwright install chromium');
}

/** Lance Chromium ; au premier usage, le télécharge. */
export async function lanceNavigateur(dit: (m: string) => void): Promise<Browser> {
  try {
    return await chromium.launch();
  } catch (e) {
    if (!/Executable doesn't exist/i.test(String(e))) throw e;
  }
  dit('Premier lancement : téléchargement du navigateur Chromium…');
  telecharge('--only-shell');
  return chromium.launch();
}

/** Fenêtre visible pour se connecter : Chrome ou Edge s'il est installé, sinon Chromium. Toujours un profil vierge. */
export async function lanceVisible(dit: (m: string) => void): Promise<Browser> {
  for (const channel of ['chrome', 'msedge', undefined])
    try {
      return await chromium.launch({ headless: false, ...(channel ? { channel } : {}) });
    } catch (e) {
      if (/headed browser without having a XServer|DISPLAY/i.test(String(e)))
        throw new Error('aucun écran disponible pour ouvrir une fenêtre');
    }
  dit('Téléchargement d’un navigateur avec fenêtre…');
  telecharge('--no-shell');
  return chromium.launch({ headless: false });
}

const LECTURE = new Set(['GET', 'HEAD', 'OPTIONS']);
export const DECONNEXION = /(log-?_?out|sign-?_?out|se d[ée]connecter|d[ée]connexion)/i;

/** Une requête GraphQL part en POST même pour lire : on la laisse passer si elle ne contient aucune écriture. */
function litGraphql(r: Request): boolean {
  if (r.method() !== 'POST') return false;
  try {
    const corps = r.postDataJSON() as { query?: unknown } | { query?: unknown }[] | null;
    const l = Array.isArray(corps) ? corps : [corps];
    return (
      l.length > 0 &&
      l.every((x) => typeof x?.query === 'string' && /^\s*(query\b|\{|fragment\b)/.test(x.query) && !/\bmutation\b/i.test(x.query))
    );
  } catch {
    return false;
  }
}

function quitte(r: Request): boolean {
  if (!['document', 'xhr', 'fetch'].includes(r.resourceType())) return false;
  const u = new URL(r.url());
  return DECONNEXION.test(decodeURI(u.pathname + u.search).slice(0, 2000));
}

export type Acces = {
  envois: boolean;
  /** Morceaux d'adresse vers lesquels les envois sont permis, par exemple « /auth/refresh ». */
  permis?: string[];
  session?: Session | null;
  http?: { username: string; password: string; origin: string } | null;
};

/** Les sondes cliquent partout : sans accord explicite, rien de ce qu'elles déclenchent ne peut écrire sur le serveur ni fermer la session. */
export async function contexte(nav: Browser, acces: Acces, bloques: Set<string>): Promise<BrowserContext> {
  const ctx = await nav.newContext({
    viewport: { width: 1280, height: 720 },
    locale: 'fr-FR',
    serviceWorkers: 'block',
    ...(acces.session ? { storageState: acces.session.etat } : {}),
    ...(acces.http ? { httpCredentials: acces.http } : {}),
  });
  if (acces.session) await remetOnglet(ctx, acces.session);
  await ctx.route('**/*', (route) => {
    const r = route.request(),
      permis = acces.envois || LECTURE.has(r.method()) || acces.permis?.some((p) => r.url().includes(p)) || litGraphql(r);
    let sort = false;
    try {
      sort = quitte(r);
    } catch {
      /* adresse mal encodée : ce n'est pas une déconnexion connue */
    }
    if (permis && !sort) return route.fallback();
    const u = new URL(r.url());
    bloques.add(`${r.method()} ${u.origin}${u.pathname}`);
    return route.abort('blockedbyclient');
  });
  return ctx;
}
