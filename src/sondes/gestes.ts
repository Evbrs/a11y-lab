import { empreinte, NOMME, ouvre, trouveControles, type Constat, type Sonde } from '../commun.js';

/** Appuie sur chaque touche seule (raccourcis) et relâche chaque clic hors de sa cible (annulation). */
export const gestes: Sonde = {
  nom: 'gestes',
  tests: ['12.9.1', '13.14.1'],
  async lance(ctx, url) {
    const out: Constat[] = [];
    let page = await ouvre(ctx, url);
    try {
      const raccourcis = async (touches = [...'abcdefghijklmnopqrstuvwxyz0123456789?/.,;:!+-=*#']): Promise<string[]> => {
        const actifs: string[] = [];
        for (const t of touches) {
          await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
          const [a, fa] = [await empreinte(page), await page.evaluate(() => document.activeElement === document.body)];
          await page.keyboard.press(t);
          await page.waitForTimeout(12);
          const change = await Promise.all([empreinte(page), page.evaluate(() => document.activeElement === document.body)])
            .then(([b, fb]) => a !== b || fa !== fb)
            .catch(() => true);
          if (change) {
            actifs.push(t);
            await page.goto(url, { waitUntil: 'load' });
            await reprend();
            if (actifs.length >= 6) break;
          }
        }
        return actifs;
      };
      // Un raccourci « ajouter » n'a aucun effet visible si les champs sont vides.
      const remplit = () =>
        page.evaluate(() =>
          document.querySelectorAll<HTMLInputElement>('input:not([type]),input[type=text],textarea').forEach((e) => {
            if (!e.value && !e.readOnly) e.value = 'essai';
          }),
        );
      let reprend = async () => {
        await remplit();
      };
      await remplit();
      // Une page qui change toute seule fausserait la comparaison.
      const repos = await empreinte(page);
      await page.waitForTimeout(400);
      const stable = repos === (await empreinte(page));
      if (!stable)
        out.push({
          test: '12.9.1',
          verdict: 'à vérifier',
          cible: 'page',
          preuve: 'la page change toute seule, la comparaison n’est pas fiable',
        });
      else {
        const actifs = await raccourcis();
        if (!actifs.length)
          out.push({
            test: '12.9.1',
            verdict: 'conforme',
            cible: 'page',
            preuve: '48 touches essayées seules, aucune ne déclenche quoi que ce soit',
          });
        else {
          let coupe = false,
            via: string | undefined;
          const RE = /raccourci|shortcut|\bctrl\b|\balt\b|touches? /i;
          // Un réglage peut être derrière un bouton « Raccourcis », et il peut y en avoir un par touche : on les cumule.
          const reglages = async () => {
            const l = await trouveControles(page, RE);
            if (l.length && !l.some((r) => r.coche)) {
              await page
                .locator(l[0]!.sel)
                .click({ timeout: 800 })
                .catch(() => {});
              return (await trouveControles(page, RE)).filter((r) => r.coche);
            }
            return l.filter((r) => r.coche);
          };
          await page.goto(url, { waitUntil: 'load' });
          const total = Math.min(4, (await reglages()).length);
          for (let k = 1; k <= total && !coupe; k++) {
            reprend = async () => {
              await remplit();
              const l = await reglages();
              via = l[0]?.via;
              for (const r of l.slice(0, k))
                await page
                  .locator(r.sel)
                  .click({ timeout: 800 })
                  .catch(() => {});
            };
            await page.goto(url, { waitUntil: 'load' });
            await reprend();
            coupe = !(await raccourcis(actifs)).length;
          }
          out.push({
            test: '12.9.1',
            verdict: !coupe ? 'échec' : via && !RE.test(via) ? 'à vérifier' : 'conforme',
            cible: `touche ${actifs.join(', ')}`,
            preuve: coupe
              ? `un réglage désactive vraiment ces raccourcis${via ? `, derrière le bouton « ${via} »` : ''}`
              : 'agit sans focus sur un composant, et aucun réglage trouvé ne la désactive',
          });
        }
      }
      await page.close();
      page = await ouvre(ctx, url);
      await page.evaluate(NOMME);
      const cibles = Math.min(
        30,
        await page.evaluate(
          () =>
            (window.__els = [
              ...document.querySelectorAll<HTMLElement>(
                'a[href],button,input,summary,[role=button],[role=tab],[role=menuitem],[role=switch],[role=checkbox],[onclick],[onmousedown],[onpointerdown],[ontouchstart],[tabindex]',
              ),
            ].filter(
              (e) =>
                e.checkVisibility() && !/^(text|email|search|password|tel|url|number|range|date)$/.test((e as HTMLInputElement).type ?? ''),
            )).length,
        ),
      );
      for (let i = 0; i < cibles && stable; i++) {
        const b = await page.evaluate((k) => {
          const e = window.__els[k];
          if (!e?.isConnected) return null;
          e.scrollIntoView({ block: 'center' });
          const r = e.getBoundingClientRect();
          return { x: r.x + r.width / 2, y: r.y + r.height / 2, nom: window.__nom(e) };
        }, i);
        if (!b) continue;
        await page.mouse.move(b.x, b.y);
        await page.waitForTimeout(20);
        const avant = await empreinte(page);
        await page.mouse.down();
        await page.waitForTimeout(60);
        const presse = await empreinte(page).catch(() => 'partie');
        await page.mouse.move(2, 2);
        await page.mouse.up();
        await page.waitForTimeout(60);
        const apres = await empreinte(page).catch(() => 'partie');
        const annule = presse === avant || apres === avant;
        out.push({
          test: '13.14.1',
          verdict: annule ? 'conforme' : 'échec',
          cible: b.nom,
          preuve: annule
            ? 'relâcher hors de la cible annule l’action'
            : 'l’action part dès l’appui et reste faite quand on relâche ailleurs',
        });
        if (!annule) {
          await page.goto(url, { waitUntil: 'load' });
          await page.evaluate(NOMME);
          break;
        }
      }
    } finally {
      await page.close();
    }
    return out;
  },
};
