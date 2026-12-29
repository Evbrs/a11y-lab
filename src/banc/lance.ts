import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { bilan, parLots } from '../commun.js';
import { coherence } from '../sondes/coherence.js';
import { SONDES } from '../sondes/index.js';
import { CAS } from './cas.js';
import { axe } from './outils.js';

const nav = await chromium.launch(),
  debut = Date.now();
const res = await parLots(CAS, 5, async (cas) => {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route('**/*', (r) => {
    const m = /\/p(\d)$/.exec(new URL(r.request().url()).pathname);
    return r.fulfill({ contentType: 'text/html', body: m ? cas.pages[Number(m[1])]! : '<!doctype html><title>Autre</title><p>Autre page' });
  });
  const urls = cas.pages.map((_, i) => `http://banc.test/p${i}`);
  const a = await axe(ctx, urls[0]!, cas.sc);
  try {
    const constats =
      urls.length > 1 ? await coherence(ctx, urls) : await SONDES.find((s) => s.tests.includes(cas.test))!.lance(ctx, urls[0]!);
    const labo = bilan(constats, cas.test);
    return {
      id: cas.id,
      test: cas.test,
      defaut: cas.defaut,
      axe: a,
      labo,
      preuve: (constats.find((k) => k.test === cas.test && k.verdict === labo) ?? constats[0])?.preuve ?? '',
    };
  } catch (e) {
    return { id: cas.id, test: cas.test, defaut: cas.defaut, axe: a, labo: 'erreur', preuve: String(e).slice(0, 200) };
  } finally {
    await ctx.close();
  }
});
await nav.close();
const d = res.filter((r) => r.defaut),
  s = res.filter((r) => !r.defaut),
  n = (l: typeof res, k: 'axe' | 'labo') => l.filter((r) => r[k] === 'échec').length;
for (const r of res) {
  const bon = r.defaut ? r.labo === 'échec' : r.labo === 'conforme';
  if (!bon || process.argv.includes('-v')) console.log(bon ? 'ok' : 'KO', r.id, r.test, '| labo:', r.labo, '| axe:', r.axe, '|', r.preuve);
}
console.log(
  `défauts trouvés : labo ${n(d, 'labo')}/${d.length}, axe ${n(d, 'axe')}/${d.length} | fausses alertes : labo ${n(s, 'labo')}/${s.length}, axe ${n(s, 'axe')}/${s.length} | ${Math.round((Date.now() - debut) / 1000)} s`,
);
writeFileSync('resultats/banc.json', JSON.stringify(res, null, 1));
// La suite de contrôle échoue si un cas du banc n'est plus reconnu.
if (res.some((r) => (r.defaut ? r.labo !== 'échec' : r.labo !== 'conforme'))) process.exitCode = 1;
