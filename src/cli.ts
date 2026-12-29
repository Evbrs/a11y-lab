#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { audite, Connexion } from './audit.js';
import { demo } from './demo.js';
import { contexte, lanceNavigateur, lanceVisible, type Acces } from './navigateur.js';
import { trouvePages } from './pages.js';
import { html, markdown, synthese } from './rapport.js';
import { criteres, NB_TESTS } from './referentiel.js';
import { connecte, enregistre, relis, type Session } from './session.js';

const AIDE = `a11y-lab : audit d’accessibilité (RGAA 5, WCAG 2.2)

Usage
  a11y-lab <adresse>                 audite l’accueil et 4 autres pages trouvées seules
  a11y-lab <adresse> <adresse> …     audite exactement ces pages
  a11y-lab --demo                    essaie l’outil sur un petit site piégé

Page derrière une connexion
  a11y-lab <adresse> --connexion     ouvre une fenêtre, tu te connectes, l’audit reprend ta session

Options
  --session <fichier>  avec --connexion, garde la session dans ce fichier ; sans, la réutilise
  --autoriser <texte>  permet les envois vers les adresses qui contiennent ce texte (ex. /auth/refresh)
  --pages <n>          nombre de pages à trouver (5 par défaut)
  --sortie <dossier>   où écrire les rapports (./rapports-a11y par défaut)
  --ci                 code de sortie 1 s’il y a une erreur à corriger ; n’ouvre pas le rapport
  --autoriser-envois   laisse les formulaires et boutons écrire sur le serveur (site de test seulement)
  --aide, --version

L’outil clique et tape dans les pages : à lancer sur ton site, ou avec l’accord de son propriétaire.`;

const dit = (m: string) => process.stderr.write(m + '\n');
const arrete = (m: string): never => {
  dit(`Erreur : ${m}`);
  process.exit(2);
};

function lisOptions() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        pages: { type: 'string', default: '5' },
        sortie: { type: 'string', default: 'rapports-a11y' },
        connexion: { type: 'boolean', default: false },
        session: { type: 'string' },
        autoriser: { type: 'string', multiple: true, default: [] },
        ci: { type: 'boolean', default: false },
        demo: { type: 'boolean', default: false },
        'autoriser-envois': { type: 'boolean', default: false },
        aide: { type: 'boolean', short: 'h', default: false },
        help: { type: 'boolean', default: false },
        version: { type: 'boolean', short: 'v', default: false },
      },
    });
  } catch (e) {
    return arrete(`${e instanceof Error ? e.message : String(e)}\n\n${AIDE}`);
  }
}

/** Accepte « monsite.fr » aussi bien que l'adresse complète. */
function adresse(brut: string): string {
  const local = /^(localhost|127\.|\[::1\])/.test(brut);
  const u = /^[a-z][a-z0-9+.-]*:\/\//i.test(brut) ? brut : `${local ? 'http' : 'https'}://${brut}`;
  if (!URL.canParse(u) || !/^https?:$/.test(new URL(u).protocol)) return arrete(`« ${brut} » n’est pas une adresse web.`);
  return new URL(u).href;
}

function ouvreRapport(fichier: string): void {
  const [cmd, args]: [string, string[]] =
    process.platform === 'darwin' ? ['open', [fichier]] : process.platform === 'win32' ? ['explorer', [fichier]] : ['xdg-open', [fichier]];
  spawn(cmd, args, { stdio: 'ignore', detached: true })
    .on('error', () => {})
    .unref();
}

/** Attend Entrée dans le terminal. Sans terminal (lancé par un assistant), c'est la fermeture de la fenêtre qui compte. */
async function attendEntree(_: unknown, signal: AbortSignal): Promise<void> {
  if (!process.stdin.isTTY) return new Promise(() => {});
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  try {
    await rl.question('', { signal });
  } catch (e) {
    if (!signal.aborted) throw e; // fenêtre fermée : plus rien à attendre
  } finally {
    rl.close();
  }
}

async function ouvreSession(url: string): Promise<Session> {
  const fenetre = await lanceVisible(dit);
  dit(
    `\nUne fenêtre s’est ouverte. Connecte-toi, puis va sur la page à auditer.\nQuand c’est fait : ${process.stdin.isTTY ? 'reviens ici et appuie sur Entrée, ou ' : ''}ferme la fenêtre.\n`,
  );
  try {
    return await connecte(fenetre, url, attendEntree);
  } finally {
    await fenetre.close();
  }
}

const { values: o, positionals } = lisOptions();
const version = (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version;
if (o.aide || o.help) {
  console.log(AIDE);
  process.exit(0);
}
if (o.version) {
  console.log(version);
  process.exit(0);
}
const nombre = Number(o.pages);
if (!Number.isInteger(nombre) || nombre < 1 || nombre > 50) arrete('--pages attend un nombre entre 1 et 50.');

const essai = o.demo ? await demo() : null;
let demandes = essai ? [essai.url] : positionals;
if (!demandes.length) {
  if (!process.stdin.isTTY) arrete(`aucune adresse donnée.\n\n${AIDE}`);
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  demandes = [(await rl.question('Adresse du site à auditer : ')).trim()];
  rl.close();
}
if (o.connexion && o.demo) arrete('--connexion et --demo ne vont pas ensemble.');
let adresses = [...new Set(demandes.map(adresse))];
// Identifiants dans l'adresse (préproduction protégée) : on s'en sert, mais ils ne doivent apparaître nulle part.
let http: Acces['http'] = null;
adresses = adresses.map((a) => {
  const u = new URL(a);
  if (u.username) http ??= { username: decodeURIComponent(u.username), password: decodeURIComponent(u.password), origin: u.origin };
  u.username = u.password = '';
  return u.href;
});
const raison = (e: unknown) => String(e instanceof Error ? e.message : e).split('\n')[0]!;
let session: Session | null = null;
try {
  if (o.connexion) {
    session = await ouvreSession(adresses[0]!);
    if (o.session) {
      enregistre(session, o.session);
      dit(`Session gardée dans ${resolve(o.session)}. Elle donne accès au compte : ne la partage pas et ne la mets pas dans git.`);
    }
    if (adresses.length === 1) adresses = [session.depart];
  } else if (o.session) session = relis(o.session);
} catch (e) {
  arrete(raison(e));
}
const acces: Acces = { envois: o['autoriser-envois'], permis: o.autoriser, session, http };
const AIDE_CONNEXION = session
  ? 'La session n’est pas reconnue, ou elle a expiré. Relance avec --connexion.'
  : 'Ajoute --connexion pour te connecter, ou donne l’adresse de la page de connexion pour auditer celle-ci.';

const nav = await lanceNavigateur(dit).catch((e: unknown) =>
  arrete(
    `le navigateur ne démarre pas. ${String(e instanceof Error ? e.message : e)
      .split('\n')
      .slice(0, 3)
      .join(' ')}\nSous Linux, essaie : npx playwright install-deps chromium`,
  ),
);
try {
  let pages = adresses;
  if (adresses.length === 1) {
    dit(`Recherche des pages de ${adresses[0]}…`);
    const ctx = await contexte(nav, acces, new Set());
    pages = await trouvePages(ctx, adresses[0]!, nombre).catch((e: unknown) =>
      arrete(
        e instanceof Connexion ? `${adresses[0]} demande une connexion. ${AIDE_CONNEXION}` : `${adresses[0]} ne s’ouvre pas : ${raison(e)}`,
      ),
    );
    await ctx.close();
  }
  dit(`${pages.length} page(s) :\n${pages.map((p) => `  ${p}`).join('\n')}`);
  const debut = Date.now();
  const [a, liste] = await Promise.all([
    audite(nav, pages, {
      acces,
      version,
      suit: (fait, total, quoi) => {
        if (process.stderr.isTTY) process.stderr.write(`\r\x1b[K${fait}/${total} ${quoi}`.slice(0, (process.stderr.columns ?? 80) + 4));
      },
    }),
    criteres(),
  ]);
  if (process.stderr.isTTY) process.stderr.write('\r\x1b[K');
  if (!a.pages.length)
    arrete(
      `aucune page n’a pu être ouverte.\n${a.nonExamine.join('\n')}${a.nonExamine.some((n) => n.includes('connexion')) ? `\n${AIDE_CONNEXION}` : ''}`,
    );

  const dossier = resolve(o.sortie),
    nom = new URL(a.pages[0]!).host.replace(/[^a-z0-9.-]/gi, '-');
  mkdirSync(dossier, { recursive: true });
  const fichier = (ext: string) => join(dossier, `${nom}.${ext}`);
  writeFileSync(fichier('html'), html(a, liste));
  writeFileSync(fichier('md'), markdown(a, liste));
  writeFileSync(fichier('json'), JSON.stringify(a, null, 1));

  const s = synthese(a),
    erreurs = s.echecs.length + s.axe.length;
  console.log(
    `${erreurs} à corriger, ${s.doutes.length + s.axeDoutes.length} à vérifier, ${s.sains.length} sans défaut détecté (${s.tests.length} tests du RGAA 5 sur ${NB_TESTS}, ${Math.round((Date.now() - debut) / 1000)} s)`,
  );
  if (a.nonExamine.length) console.log(`${a.nonExamine.length} essai(s) non abouti(s), détaillé(s) dans le rapport`);
  if (a.envoisBloques.length) console.log(`${a.envoisBloques.length} envoi(s) vers un serveur bloqué(s) par sécurité`);
  console.log(`Rapport : ${fichier('html')}`);
  if (essai?.recus.length) arrete(`la démo a reçu des envois qui devaient être bloqués : ${essai.recus.join(', ')}`);
  if (a.connecte) console.log('Le rapport peut citer des textes privés du compte : relis-le avant de le partager.');
  if (a.sessionPerdue.length)
    arrete(`la session s’est fermée pendant l’audit, les résultats de ${a.sessionPerdue.length} page(s) sont à refaire.`);
  if (o.ci) process.exitCode = erreurs ? 1 : 0;
  else if (process.stdout.isTTY) ouvreRapport(fichier('html'));
} finally {
  await nav.close();
  essai?.ferme();
}
