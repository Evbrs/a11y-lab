import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from 'playwright';
import { audite } from '../audit.js';
import { contexte, lanceNavigateur, lanceVisible, type Acces } from '../navigateur.js';
import { trouvePages } from '../pages.js';
import { connecte, enregistre, propre, relis } from '../session.js';

/** Faux site à connexion, avec les pièges qui font échouer un audit : deux déconnexions, un jeton d'onglet, une session prolongée par envoi. */
const ouvertes = new Set<string>(),
  ecritures: string[] = [];
let sorties = 0;
const tete = (t: string) =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${t}</title></head><body style="font:18px sans-serif">`;
const FORME = `<main><h1>Connexion</h1><form method="post" action="/login"><label>Nom <input name="nom"></label> <label>Mot de passe <input type="password" name="mdp"></label> <button>Entrer</button></form></main>`;
const PRIVEE = (
  titre: string,
) => `${tete(titre)}<header><nav aria-label="Principale"><a href="/compte">Compte</a> <a href="/profil">Profil</a> <a href="/deconnexion">Sortir</a></nav>
<button id="sort">Se déconnecter</button></header><main><h1>${titre}</h1><p style="color:#aaa">Solde secret de Camille</p><p id="donnee"></p></main><script>
if(!sessionStorage.getItem('jeton'))location.href='/login';
document.querySelector('#sort').onclick=()=>{sessionStorage.clear();fetch('/deconnexion',{method:'POST'}).finally(()=>location.href='/login')};
fetch('/graphql',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({query:'query { solde }'})}).then(r=>r.json()).then(j=>{document.querySelector('#donnee').textContent='Données chargées : '+j.solde});
let fin=Date.now()+900000;
setInterval(()=>fetch('/refresh',{method:'POST'}).then(()=>{fin=Date.now()+900000}).catch(()=>{}),300000);
setInterval(()=>{if(Date.now()>fin)location.href='/login'},10000);
</script></body></html>`;
const serveur = createServer((q, r) => {
  const cookie = /sid=(\w+)/.exec(q.headers.cookie ?? '')?.[1] ?? '',
    dedans = ouvertes.has(cookie);
  const rend = (c: string, code = 200, h: Record<string, string> = {}) =>
    r.writeHead(code, { 'content-type': 'text/html; charset=utf-8', ...h }).end(c);
  let corps = '';
  q.on('data', (d: Buffer) => (corps += d.toString())).on('end', () => {
    if (q.method === 'POST' && q.url !== '/login') ecritures.push(`${q.url} ${corps}`);
    if (q.url === '/login' && q.method === 'POST') {
      const sid = `s${ouvertes.size + 1}`;
      ouvertes.add(sid);
      return rend(`<script>sessionStorage.setItem('jeton','secret-onglet');location.href='/compte?code=secret-url'</script>`, 200, {
        'set-cookie': `sid=${sid}; HttpOnly; Path=/`,
      });
    }
    if (q.url === '/login') return rend(tete('Connexion') + FORME);
    if (q.url === '/deconnexion') {
      sorties++;
      ouvertes.delete(cookie);
      return rend('', 302, { location: '/login' });
    }
    if (q.url === '/graphql') return rend('{"solde":42}', 200, { 'content-type': 'application/json' });
    if (q.url === '/meme-adresse') return rend(dedans ? PRIVEE('Même adresse') : tete('Connexion') + FORME);
    if (/^\/(compte|profil)/.test(q.url ?? ''))
      return dedans ? rend(PRIVEE(q.url!.startsWith('/compte') ? 'Mon compte' : 'Mon profil')) : rend('', 302, { location: '/login' });
    return rend('', 404);
  });
});
await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;

let rates = 0;
const verifie = (quoi: string, ok: boolean, detail: unknown = '') => {
  if (!ok) rates++;
  console.log(ok ? 'ok' : 'KO', quoi, ok ? '' : detail);
};
const refus = (p: Promise<unknown>) =>
  p.then(
    () => 'accepté',
    (e: unknown) => String(e),
  );
const seConnecte = async (page: Page) => {
  await page.fill('[name=nom]', 'camille');
  await page.fill('[name=mdp]', 'x');
  await page.click('button');
  await page.waitForURL('**/compte*');
  await page.waitForTimeout(700);
};
const nav = await lanceNavigateur(console.log),
  dossier = mkdtempSync(join(tmpdir(), 'a11y-session-')),
  fichier = join(dossier, 's.json');
const pages = async (acces: Acces, url: string, n: number) => {
  const ctx = await contexte(nav, acces, new Set());
  try {
    return await trouvePages(ctx, url, n);
  } finally {
    await ctx.close();
  }
};
try {
  verifie('sans session, la page privée est refusée', /login/.test(await refus(pages({ envois: false }, base + '/compte', 3))));

  // VISIBLE=1 essaie la vraie fenêtre ; fermer la page imite une personne qui ferme la fenêtre.
  const fenetre = process.env.VISIBLE ? await lanceVisible(console.log) : nav;
  const session = await connecte(fenetre, base + '/compte', async (page) => {
    await seConnecte(page);
    if (process.env.VISIBLE) {
      await page.close();
      await new Promise(() => {});
    }
  });
  if (fenetre !== nav) await fenetre.close();
  verifie(
    'la session part de la page où la personne s’est arrêtée, sans jeton dans l’adresse',
    session.depart === base + '/compte',
    session.depart,
  );
  enregistre(session, fichier);
  verifie(
    'le fichier de session n’est lisible que par son propriétaire',
    process.platform === 'win32' || (statSync(fichier).mode & 0o777) === 0o600,
  );
  const acces: Acces = { envois: false, session: relis(fichier) };

  const trouvees = await pages(acces, session.depart, 5);
  verifie(
    'les pages privées sont trouvées, jamais le lien de déconnexion',
    trouvees.join() === [base + '/compte', base + '/profil'].join(),
    trouvees,
  );
  const a = await audite(nav, [...trouvees, base + '/meme-adresse'], { acces, version: 'banc' });
  verifie('les trois pages privées sont auditées', a.pages.length === 3, a.nonExamine);
  verifie('tous les essais aboutissent', a.nonExamine.length === 0, a.nonExamine);
  verifie(
    'le défaut placé dans la page privée est trouvé',
    a.pages.every((p) =>
      a.constats.some((c) => c.page === p && c.test === '3.2.1' && c.verdict === 'échec' && c.cible.includes('Solde secret')),
    ),
  );
  const lecture = JSON.stringify(a.constats).includes('Données chargées : 42');
  verifie('la lecture GraphQL passe', lecture);
  verifie(
    'aucune écriture n’atteint le serveur',
    ecritures.every((e) => e.startsWith('/graphql {"query":"query')),
    ecritures.filter((e) => !e.startsWith('/graphql')),
  );
  verifie('aucun essai ne ferme la session', sorties === 0 && a.sessionPerdue.length === 0, [sorties, a.sessionPerdue]);
  const temps = a.constats.filter((c) => c.test.startsWith('13.1.'));
  verifie(
    'la prolongation bloquée donne un doute, pas un défaut',
    temps.length > 0 && temps.every((c) => c.verdict === 'à vérifier'),
    temps,
  );
  verifie('aucun secret dans les résultats', !/secret-onglet|secret-url|sid=|"s1"/.test(JSON.stringify(a)));

  ecritures.length = 0;
  const avecRefresh = await audite(nav, [base + '/compte'], { acces: { ...acces, permis: ['/refresh'] }, version: 'banc' });
  verifie(
    '--autoriser laisse passer la prolongation, et elle seule',
    ecritures.some((e) => e.startsWith('/refresh')) && ecritures.every((e) => /^\/(refresh|graphql) /.test(e)),
    ecritures,
  );
  verifie(
    'la limite de temps devient alors conforme',
    avecRefresh.constats.filter((c) => c.test.startsWith('13.1.')).every((c) => c.verdict === 'conforme'),
    avecRefresh.constats.filter((c) => c.test.startsWith('13.1.')),
  );

  ouvertes.clear();
  const morte = await audite(nav, [base + '/compte', base + '/meme-adresse'], { acces, version: 'banc' });
  verifie(
    'une session expirée est reconnue, même à la même adresse',
    morte.pages.length === 0 && morte.nonExamine.every((n) => n.includes('connexion')),
    morte.nonExamine,
  );
  verifie('une adresse garde ses paramètres utiles', propre('https://x.fr/a?page=2&token=abc') === 'https://x.fr/a?page=2');
  verifie(
    'un fichier quelconque est refusé',
    /n’est pas une session|illisible/.test(
      await refus(Promise.resolve().then(() => relis(new URL('../../package.json', import.meta.url).pathname))),
    ),
  );
} finally {
  await nav.close();
  serveur.close();
  serveur.closeAllConnections();
  rmSync(dossier, { recursive: true, force: true });
}
console.log(rates ? `${rates} contrôle(s) en échec` : 'connexion : tout est bon');
process.exitCode = rates ? 1 : 0;
