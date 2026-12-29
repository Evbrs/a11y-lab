import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { bilan, type Constat } from './commun.js';
import { limite, parLots } from './banc/outils.js';
import { coherence } from './sondes/coherence.js';
import { SONDES } from './sondes/index.js';

/** node dist/audit.js <adresse> [<autre page du même site>…] : lance toutes les sondes et écrit un rapport avec les preuves. */
const urls = process.argv.slice(2);
if (!urls.length || !urls.every((u) => URL.canParse(u) && /^https?:$/.test(new URL(u).protocol))) { console.error('Usage : npm run audit -- https://exemple.fr https://exemple.fr/contact'); process.exit(1); }
const nav = await chromium.launch(), constats: (Constat & { page: string; sonde: string })[] = [], pannes: string[] = [];
const nouveau = () => nav.newContext({ viewport: { width: 1280, height: 720 }, locale: 'fr-FR' });
await parLots(urls.flatMap((url) => SONDES.map((s) => ({ url, s }))), 4, async ({ url, s }) => {
  const ctx = await nouveau();
  try { for (const c of await limite(s.lance(ctx, url), 100)) constats.push({ ...c, page: url, sonde: s.nom }); } catch (e) { pannes.push(`${s.nom} sur ${url} : ${String(e).split('\n')[0]}`); }
  await ctx.close().catch(() => {});
});
if (urls.length > 1) { const ctx = await nouveau(); for (const c of await coherence(ctx, urls)) constats.push({ ...c, page: 'ensemble', sonde: 'cohérence' }); await ctx.close(); }
await nav.close();
const tests = [...new Set(constats.map((c) => c.test))].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
const l = [`# Audit de ${new URL(urls[0]!).host}`, '', `${urls.length} page(s), ${tests.length} tests du RGAA 5 (bêta) examinés sur 292. Ce rapport ne vaut pas déclaration de conformité.`, ''];
for (const t of tests) { const k = constats.filter((c) => c.test === t), v = bilan(k, t); l.push(`## ${t} : ${v}`, '', ...(v === 'conforme' ? [`${k.length} vérification(s), par exemple : ${k[0]!.preuve}.`] : k.filter((c) => c.verdict !== 'conforme').slice(0, 12).map((c) => `- **${c.verdict}** ${c.cible} (${c.page}) : ${c.preuve}`)), ''); }
if (pannes.length) l.push('## Non examiné', '', ...pannes.map((p) => `- ${p}`), '');
mkdirSync('rapports', { recursive: true });
const f = `rapports/${new URL(urls[0]!).host}`; writeFileSync(f + '.md', l.join('\n')); writeFileSync(f + '.json', JSON.stringify({ urls, constats, pannes }, null, 1));
console.log(l.join('\n'));
