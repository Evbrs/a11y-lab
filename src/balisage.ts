import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { AxeBuilder } from '@axe-core/playwright';
import axe from 'axe-core';
import type { BrowserContext } from 'playwright';
import { ouvre } from './commun.js';

// axe est chargé dans chaque cadre de la page : la traduction doit l'être avec lui.
const locale = readFileSync(createRequire(import.meta.url).resolve('axe-core/locales/fr.json'), 'utf8');
const axeSource = `${axe.source};axe.configure({ locale: ${locale} });`;

export type Balisage = {
  regle: string;
  titre: string;
  aide: string;
  gravite: string;
  wcag: string[];
  page: string;
  sur: boolean;
  elements: { cible: string; preuve: string }[];
};

/** Le code de la page vu par axe : ses erreurs, et les questions qu'il laisse ouvertes. */
export async function balisage(ctx: BrowserContext, url: string): Promise<Balisage[]> {
  const page = await ouvre(ctx, url);
  try {
    const r = await new AxeBuilder({ page, axeSource })
      .options({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })
      .analyze();
    return [...r.violations.map((v) => ({ v, sur: true })), ...r.incomplete.map((v) => ({ v, sur: false }))].map(({ v, sur }) => ({
      regle: v.id,
      titre: v.help,
      aide: v.helpUrl,
      gravite: v.impact ?? 'inconnue',
      wcag: v.tags.flatMap((t) => {
        const m = /^wcag(\d)(\d)(\d+)$/.exec(t);
        return m ? [`${m[1]}.${m[2]}.${m[3]}`] : [];
      }),
      page: url,
      sur,
      elements: v.nodes.map((n) => ({
        cible: n.target.flat().join(' '),
        preuve: [...n.any, ...n.all, ...n.none].map((c) => c.message).join(' ; '),
      })),
    }));
  } finally {
    await page.close();
  }
}
