import type { Audit, ConstatSitue } from './audit.js';
import type { Balisage } from './balisage.js';
import { bilan } from './commun.js';
import { FICHES } from './fiches.js';
import { lienRgaa, NB_CRITERES, NB_TESTS, type Critere } from './referentiel.js';

const MAX = 15;
const GRAVITES: Record<string, string> = { critical: 'bloquant', serious: 'grave', moderate: 'moyen', minor: 'mineur' };
const pluriel = (n: number, un: string, des = `${un}s`) => `${n} ${n > 1 ? des : un}`;

type Groupe = { test: string; constats: ConstatSitue[] };
type RegleAxe = {
  regle: string;
  titre: string;
  aide: string;
  gravite: string;
  wcag: string[];
  elements: { page: string; cible: string; preuve: string }[];
};

/** Range les constats une seule fois ; les trois formats de rapport partent de là. */
export function synthese(a: Audit) {
  const tests = [...new Set(a.constats.map((c) => c.test))].sort((x, y) => x.localeCompare(y, 'fr', { numeric: true }));
  const groupes = (verdict: string): Groupe[] =>
    tests
      .filter((t) => bilan(a.constats, t) === verdict)
      .map((test) => ({ test, constats: a.constats.filter((c) => c.test === test && c.verdict === verdict) }));
  // Notre mesure et celle d'axe portent sur les mêmes textes : quand les deux signalent un contraste, on ne le compte qu'une fois.
  const contrasteVu = new Set(a.constats.filter((c) => c.test.startsWith('3.2.') && c.verdict === 'échec').map((c) => c.page));
  const axe = (sur: boolean): RegleAxe[] => {
    const regles = new Map<string, RegleAxe>();
    for (const b of a.balisage.filter((x: Balisage) => x.sur === sur)) {
      if (b.regle === 'color-contrast' && contrasteVu.has(b.page)) continue;
      const r = regles.get(b.regle) ?? {
        regle: b.regle,
        titre: b.titre,
        aide: b.aide,
        gravite: GRAVITES[b.gravite] ?? b.gravite,
        wcag: b.wcag,
        elements: [],
      };
      r.elements.push(...b.elements.map((e) => ({ page: b.page, ...e })));
      regles.set(b.regle, r);
    }
    const ordre = Object.values(GRAVITES);
    return [...regles.values()].sort((x, y) => ordre.indexOf(x.gravite) - ordre.indexOf(y.gravite));
  };
  // Un test en échec peut aussi porter des doutes sur d'autres éléments : on ne les perd pas.
  const doutes = tests
    .map((test) => ({ test, constats: a.constats.filter((c) => c.test === test && c.verdict === 'à vérifier') }))
    .filter((g) => g.constats.length);
  return { tests, echecs: groupes('échec'), doutes, sains: groupes('conforme'), axe: axe(true), axeDoutes: axe(false) };
}

const LIMITES =
  'Ce rapport est une aide à l’audit, pas une déclaration de conformité. « Aucun défaut détecté » veut dire que nos essais n’ont rien trouvé, pas que le critère est respecté en entier.';

export function markdown(a: Audit, liste: Critere[] | null): string {
  const s = synthese(a);
  const ligne = (e: { cible: string; page: string; preuve: string; verdict?: string }) =>
    `- ${e.cible.replace(/\s+/g, ' ')} (${e.page}) : ${e.preuve.replace(/\s+/g, ' ')}`;
  const lignes = (l: Parameters<typeof ligne>[0][]) => [
    ...l.slice(0, MAX).map(ligne),
    ...(l.length > MAX ? [`- et ${l.length - MAX} de plus, dans le fichier JSON`] : []),
  ];
  const bloc = (g: Groupe) => {
    const f = FICHES[g.test];
    return [`### ${g.test} ${f?.titre ?? ''}`, '', ...(f ? [f.pourquoi, '', `**Piste :** ${f.piste}`, ''] : []), ...lignes(g.constats), ''];
  };
  const blocAxe = (r: RegleAxe) => [
    `### ${r.titre} (${r.gravite}, WCAG ${r.wcag.join(', ')})`,
    '',
    ...lignes(r.elements),
    '',
    `[Explication](${r.aide})`,
    '',
  ];
  const restants = liste?.filter((c) => !c.tests.some((t) => s.tests.includes(t)));
  return [
    `# Audit d’accessibilité de ${new URL(a.pages[0]!).host}`,
    '',
    `${new Date(a.date).toLocaleString('fr-FR')}, a11y-lab ${a.version}, ${pluriel(a.pages.length, 'page')}.`,
    `RGAA 5 (bêta) : ${s.tests.length} tests examinés par les sondes sur ${NB_TESTS}. ${LIMITES}`,
    '',
    ...(alerte(a) ? [`**${alerte(a)}**`, ''] : []),
    ...(a.connecte ? [PRIVE, ''] : []),
    '## Pages',
    '',
    ...a.pages.map((p) => `- ${p}`),
    '',
    `## À corriger, constaté par essai (${s.echecs.length})`,
    '',
    ...s.echecs.flatMap(bloc),
    `## À corriger, dans le code, selon axe (${s.axe.length})`,
    '',
    ...s.axe.flatMap(blocAxe),
    `## À vérifier par une personne (${s.doutes.length + s.axeDoutes.length})`,
    '',
    ...s.doutes.flatMap(bloc),
    ...s.axeDoutes.flatMap(blocAxe),
    `## Aucun défaut détecté (${s.sains.length})`,
    '',
    ...s.sains.map((g) => `- ${g.test} ${FICHES[g.test]?.titre ?? ''} : ${pluriel(g.constats.length, 'vérification')}`),
    '',
    ...(a.nonExamine.length ? ['## Essais non aboutis', '', ...a.nonExamine.map((n) => `- ${n}`), ''] : []),
    ...(a.envoisBloques.length ? ['## Envois bloqués par sécurité', '', ...a.envoisBloques.map((n) => `- ${n}`), ''] : []),
    ...(restants
      ? [
          `## Critères que les sondes n’ont pas examinés (${restants.length} sur ${NB_CRITERES})`,
          '',
          ...restants.map((c) => `- ${c.numero} ${c.titre}`),
          '',
        ]
      : []),
  ].join('\n');
}

const alerte = (a: Audit): string =>
  a.sessionPerdue.length
    ? `La session s’est fermée pendant l’audit : les résultats de ces pages sont à refaire (${a.sessionPerdue.join(', ')}).`
    : '';
const PRIVE = 'Audit fait avec un compte connecté : ce rapport peut citer des textes privés. Relis-le avant de le partager.';

const h = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const lien = (url: string, texte: string) => (/^https?:\/\//.test(url) ? `<a href="${h(url)}">${h(texte)}</a>` : h(texte));

const STYLE = `
:root{color-scheme:light dark;--fond:#fff;--carte:#f5f6f8;--texte:#16181d;--doux:#43474f;--trait:#7b808a;--lien:#0b3d91;--rouge:#8c1111;--ambre:#6b4200;--vert:#0d5230}
@media (prefers-color-scheme:dark){:root{--fond:#14161a;--carte:#1f2228;--texte:#f1f2f4;--doux:#c9ccd3;--trait:#8b909a;--lien:#a9c7ff;--rouge:#ffb3ad;--ambre:#ffd08a;--vert:#9be3ba}}
*{box-sizing:border-box}
html{scroll-behavior:auto}
body{margin:0;background:var(--fond);color:var(--texte);font:1.0625rem/1.6 system-ui,sans-serif}
header,main{max-width:58rem;margin:0 auto;padding:1.5rem 1.25rem}
main{padding-top:0}
h1{font-size:1.9rem;line-height:1.2;margin:0 0 .5rem;overflow-wrap:anywhere}
h2{font-size:1.4rem;margin:2.75rem 0 1rem}
h3{font-size:1.1rem;margin:0 0 .35rem}
p{margin:.35rem 0;max-width:70ch}
a{color:var(--lien);text-underline-offset:.15em}
a:focus-visible,summary:focus-visible{outline:3px solid var(--lien);outline-offset:3px}
.evite{position:absolute;left:-999rem}.evite:focus{position:static}
.chiffres{display:flex;flex-wrap:wrap;gap:1rem 2.5rem;list-style:none;padding:0;margin:1.5rem 0}
.chiffres strong{display:block;font-size:2.2rem;line-height:1.1;font-variant-numeric:tabular-nums}
.rouge{color:var(--rouge)}.ambre{color:var(--ambre)}.vert{color:var(--vert)}
article{background:var(--carte);border-radius:.5rem;padding:1.1rem 1.25rem;margin:0 0 1rem}
.doux{color:var(--doux)}
ul{padding-left:1.25rem}li{margin:.4rem 0;overflow-wrap:anywhere}
code{font:.9em ui-monospace,monospace}
summary{cursor:pointer;padding:.4rem 0;font-weight:600}
@media print{details::details-content{content-visibility:visible;display:block}article{break-inside:avoid}}
`;

export function html(a: Audit, liste: Critere[] | null): string {
  const s = synthese(a),
    plusieurs = a.pages.length > 1,
    hote = new URL(a.pages[0]!).host;
  const chemin = (p: string) => (plusieurs ? (URL.canParse(p) ? new URL(p).pathname + new URL(p).search : p) : '');
  const element = (e: { cible: string; page: string; preuve: string }) =>
    `<li><code>${h(e.cible)}</code>${chemin(e.page) ? ` <span class="doux">(${h(chemin(e.page))})</span>` : ''}<br>${h(e.preuve)}</li>`;
  const elements = (l: Parameters<typeof element>[0][]) => {
    const debut = `<ul>${l.slice(0, 5).map(element).join('')}</ul>`;
    if (l.length <= 5) return debut;
    const suite = l.slice(5, 100);
    return `${debut}<details><summary>Voir ${pluriel(suite.length, 'autre élément', 'autres éléments')}</summary><ul>${suite.map(element).join('')}</ul>${l.length > 100 ? `<p>La suite (${l.length - 100}) est dans le fichier JSON.</p>` : ''}</details>`;
  };
  const carte = (g: Groupe) => {
    const f = FICHES[g.test];
    return `<article><h3>${h(f?.titre ?? 'Test')}</h3><p class="doux">${lien(lienRgaa(g.test), `RGAA 5, test ${g.test}`)}</p>${f ? `<p>${h(f.pourquoi)}</p><p><strong>Piste :</strong> ${h(f.piste)}</p>` : ''}${elements(g.constats)}</article>`;
  };
  const carteAxe = (r: RegleAxe) =>
    `<article><h3>${h(r.titre)}</h3><p class="doux">${h(r.gravite)}, WCAG ${h(r.wcag.join(', '))}, ${lien(r.aide, `explication de la règle ${r.regle}`)}</p>${elements(r.elements)}</article>`;
  const section = (titre: string, corps: string) => (corps ? `<section><h2>${h(titre)}</h2>${corps}</section>` : '');
  const puces = (l: string[]) => (l.length ? `<ul>${l.map((x) => `<li>${h(x)}</li>`).join('')}</ul>` : '');
  const touches = liste?.filter((c) => c.tests.some((t) => s.tests.includes(t))) ?? [];
  const restants = liste?.filter((c) => !touches.includes(c)) ?? [];
  const themes = [...new Set(restants.map((c) => c.theme))];
  const nbEchecs = s.echecs.length + s.axe.length,
    nbDoutes = s.doutes.length + s.axeDoutes.length;
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Audit d’accessibilité de ${h(hote)}</title><style>${STYLE}</style></head><body>
<a class="evite" href="#contenu">Aller au contenu</a>
<header><h1>Audit d’accessibilité de ${h(hote)}</h1>
<p class="doux">${h(new Date(a.date).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' }))}, a11y-lab ${h(a.version)}</p></header>
<main id="contenu" tabindex="-1">
${alerte(a) ? `<p class="rouge"><strong>${h(alerte(a))}</strong></p>` : ''}${a.connecte ? `<p>${PRIVE}</p>` : ''}
<ul class="chiffres"><li><strong class="${nbEchecs ? 'rouge' : ''}">${nbEchecs}</strong>à corriger</li><li><strong class="${nbDoutes ? 'ambre' : ''}">${nbDoutes}</strong>à vérifier</li><li><strong class="vert">${s.sains.length}</strong>sans défaut détecté</li></ul>
<p>${s.tests.length} tests du RGAA 5 (bêta) examinés par les sondes sur ${NB_TESTS}, plus les règles automatiques d’axe. ${LIMITES}</p>
<details><summary>${pluriel(a.pages.length, 'page examinée', 'pages examinées')}</summary><ul>${a.pages.map((p) => `<li>${lien(p, p)}</li>`).join('')}</ul></details>
${section('À corriger : constaté en essayant la page', s.echecs.map(carte).join(''))}
${section('À corriger : dans le code de la page', s.axe.map(carteAxe).join(''))}
${section('À vérifier par une personne', s.doutes.map(carte).join('') + s.axeDoutes.map(carteAxe).join(''))}
${section('Aucun défaut détecté', s.sains.length ? `<ul>${s.sains.map((g) => `<li>${lien(lienRgaa(g.test), g.test)} ${h(FICHES[g.test]?.titre ?? '')}, ${pluriel(g.constats.length, 'vérification')}</li>`).join('')}</ul>` : '')}
${section('Essais non aboutis', puces(a.nonExamine))}
${section('Envois bloqués par sécurité', a.envoisBloques.length ? `<p>Pendant les essais, la page a voulu envoyer ces données au serveur. Certaines parties ont pu réagir autrement que d’habitude.</p>${puces(a.envoisBloques)}` : '')}
${section(
  'Ce qu’il reste à contrôler à la main',
  liste
    ? `<p>${restants.length} critères sur ${NB_CRITERES} n’ont pas été examinés par les sondes. Les ${touches.length} autres ne le sont qu’en partie.</p>${themes
        .map((t) => {
          const l = restants.filter((c) => c.theme === t);
          return `<details><summary>${h(t)} (${l.length})</summary><ul>${l.map((c) => `<li>${lien(lienRgaa(c.numero), c.numero)} ${h(c.titre)}</li>`).join('')}</ul></details>`;
        })
        .join('')}`
    : `<p>La liste officielle des critères n’a pas pu être chargée. Elle est sur ${lien('https://rgaa5.accessibilite.numerique.gouv.fr/rgaa/web/', 'le site du RGAA 5')}.</p>`,
)}
</main></body></html>`;
}
