import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { bilan, limite, parLots, type Verdict } from '../commun.js';
import { SONDES } from '../sondes/index.js';
import { axe, cache } from './outils.js';

/** Juge indépendant : les cas de test officiels du W3C (ACT), que nous n'avons pas écrits. Règle ACT → tests RGAA 5. */
const REGLES: Record<string, { sc: string; tests: string[] }> = {
  '80af7b': { sc: '2.1.2', tests: ['12.8.1'] },
  oj04fd: { sc: '2.4.7', tests: ['10.5.1'] },
  ffbc54: { sc: '2.1.4', tests: ['12.9.1'] },
  bc659a: { sc: '2.2.1', tests: ['13.1.1', '13.1.2'] },
  efbfc7: { sc: '2.2.2', tests: ['13.9.1'] },
  afw4f7: { sc: '1.4.3', tests: ['3.2.1', '3.2.2', '3.2.3', '3.2.4'] },
};
type Cas = { ruleId: string; expected: 'passed' | 'failed' | 'inapplicable'; url: string; testcaseTitle: string };
const cas = (JSON.parse(readFileSync('act/testcases.json', 'utf8')) as { testcases: Cas[] }).testcases.filter(
  (c) => c.ruleId in REGLES && (!process.argv[2] || process.argv[2] === c.ruleId),
);
const nav = await chromium.launch(),
  debut = Date.now();
const res = await parLots(cas, 6, async (c) => {
  const { sc, tests } = REGLES[c.ruleId]!,
    ctx = await nav.newContext({ viewport: { width: 1280, height: 720 } });
  let labo: Verdict | 'sans objet' | 'erreur' = 'erreur',
    preuve = '';
  await cache(ctx);
  const t0 = Date.now();
  const a = await axe(ctx, c.url, sc);
  try {
    const k = (await limite(SONDES.find((s) => s.tests.includes(tests[0]!))!.lance(ctx, c.url), 30)).filter((x) => tests.includes(x.test));
    const v = tests.map((t) => bilan(k, t));
    labo = v.includes('échec') ? 'échec' : v.includes('à vérifier') ? 'à vérifier' : v.includes('conforme') ? 'conforme' : 'sans objet';
    preuve = k.find((x) => x.verdict === labo)?.preuve ?? '';
  } catch (e) {
    preuve = String(e).slice(0, 160);
  }
  await ctx.close().catch(() => {});
  if (Date.now() - t0 > 12000) console.log('lent', c.ruleId, c.testcaseTitle, Date.now() - t0);
  return { regle: c.ruleId, titre: c.testcaseTitle, attendu: c.expected, labo, axe: a, preuve, url: c.url };
});
await nav.close();
for (const r of res)
  if ((r.attendu === 'failed') !== (r.labo === 'échec') || r.labo === 'erreur')
    console.log(r.regle, r.titre, '| attendu', r.attendu, '| labo', r.labo, '| axe', r.axe, '|', r.preuve, '|', r.url.slice(-46));
for (const g of [...Object.keys(REGLES), 'total']) {
  const l = res.filter((r) => g === 'total' || r.regle === g);
  if (!l.length) continue;
  const f = l.filter((r) => r.attendu === 'failed'),
    s = l.filter((r) => r.attendu !== 'failed');
  const n = (x: typeof l, k: 'labo' | 'axe') => x.filter((r) => r[k] === 'échec').length;
  console.log(
    g,
    `trouvés : labo ${n(f, 'labo')}/${f.length}, axe ${n(f, 'axe')}/${f.length} | fausses alertes : labo ${n(s, 'labo')}/${s.length}, axe ${n(s, 'axe')}/${s.length}`,
  );
}
console.log(Math.round((Date.now() - debut) / 1000), 's');
writeFileSync(`resultats/act${process.argv[2] ? '-' + process.argv[2] : ''}.json`, JSON.stringify(res, null, 1));
