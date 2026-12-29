import { contraste, lum, NOMME, ouvre, photo, type Constat, type Sonde } from '../commun.js';

const FOCUSABLES =
  'a[href],area[href],button,input:not([type=hidden]),select,textarea,summary,iframe,audio[controls],video[controls],[tabindex],[contenteditable=""],[contenteditable=true]';
const MAX = 60;

/** Parcourt la page au vrai clavier : pièges, focus invisible, focus masqué, changement de contexte à la prise de focus. */
export const clavier: Sonde = {
  nom: 'clavier',
  tests: ['7.4.2', '10.5.1', '10.6.1', '12.8.1'],
  async lance(ctx, url) {
    const constats: Constat[] = [];
    const page = await ouvre(ctx, url);
    try {
      await page.evaluate(NOMME);
      await page.addStyleTag({ content: 'html,body,*{scroll-behavior:auto!important}' }); // sinon la mesure part avant la fin du défilement
      const n = await page.evaluate(
        ([sel, max]) => {
          window.__els = [...document.querySelectorAll<HTMLElement>(sel)]
            .filter(
              (e) =>
                e.tabIndex >= 0 &&
                !(e as HTMLButtonElement).disabled &&
                e.checkVisibility({ visibilityProperty: true }) &&
                !e.closest('[inert]'),
            )
            .slice(0, max);
          // Deux bornes en début et fin de page : les atteindre au clavier prouve que l'on est sorti.
          window.__fin = [0, 1].map((i) => {
            const b = document.createElement('button');
            b.style.cssText = 'all:initial;position:fixed;bottom:0;right:0;width:1px;height:1px;opacity:0';
            b.setAttribute('aria-hidden', 'true');
            i ? document.body.append(b) : document.body.prepend(b);
            return b;
          });
          return window.__els.length;
        },
        [FOCUSABLES, MAX] as const,
      );
      const depart = page.url();
      let contexte = false;
      ctx.on('page', () => {
        contexte = true;
      });
      const ou = () =>
        page.evaluate(() => {
          const a = document.activeElement as HTMLElement;
          return window.__fin.includes(a) || a === document.body ? -1 : window.__els.indexOf(a);
        });

      await page.keyboard.press('Tab'); // la page passe en mode clavier : :focus-visible s'applique
      const suit = async (i: number, touche: string): Promise<boolean> => {
        await page.evaluate((k) => window.__els[k]?.focus(), i);
        const vus = new Set<number>();
        for (let k = 0; k <= n + 1; k++) {
          await page.keyboard.press(touche);
          await page.waitForTimeout(15);
          const la = await ou();
          if (la === -1) return true;
          if (libres.has(la)) return true;
          if (vus.has(la) && vus.size) return false;
          vus.add(la);
        }
        return false;
      };
      const libres = new Set<number>();
      for (let i = 0; i < n; i++) {
        const nom = await page.evaluate((k) => window.__nom(window.__els[k] ?? null), i);
        await page.evaluate(() => window.__fin[1]?.focus());
        await page.evaluate((k) => window.__els[k]?.focus(), i);
        await page.waitForTimeout(40);
        if (page.url() !== depart || contexte) {
          constats.push({
            test: '7.4.2',
            verdict: 'échec',
            cible: nom,
            preuve: contexte ? 'une fenêtre s’ouvre dès la prise de focus' : `la prise de focus mène à ${page.url()}`,
          });
          return constats;
        }
        const etat = await page.evaluate((k) => {
          const e = window.__els[k]!;
          const r = e.getBoundingClientRect();
          let vus = 0,
            dedans = 0;
          for (const fx of [0.08, 0.3, 0.5, 0.7, 0.92])
            for (const fy of [0.1, 0.5, 0.9]) {
              const x = r.left + r.width * fx,
                y = r.top + r.height * fy;
              if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
              dedans++;
              const h = document.elementFromPoint(x, y);
              if (h && (e.contains(h) || h.contains(e) || (h.closest('label') as HTMLLabelElement | null)?.control === e)) vus++;
            }
          return { actif: document.activeElement === e, vus, dedans, taille: r.width * r.height };
        }, i);
        if (!etat.actif) continue;
        constats.push({ test: '7.4.2', verdict: 'conforme', cible: nom, preuve: 'la prise de focus ne change rien au contexte' });
        const apres = await photo(page);
        // Défilement entre les deux photos : on refait la photo « sans focus » à la même position.
        await page.evaluate(() => window.__fin[1]?.focus({ preventScroll: true }));
        const sans = await photo(page);
        let net = 0,
          faible = 0;
        for (let p = 0; p < apres.data.length; p += 4) {
          if (apres.data[p] === sans.data[p] && apres.data[p + 1] === sans.data[p + 1] && apres.data[p + 2] === sans.data[p + 2]) continue;
          contraste(lum(apres, p), lum(sans, p)) >= 1.5 ? net++ : faible++;
        }
        constats.push({
          test: '10.5.1',
          cible: nom,
          verdict: net >= 12 ? 'conforme' : net + faible === 0 ? 'échec' : 'à vérifier',
          preuve: net + faible === 0 ? 'aucun pixel ne change à la prise de focus' : `${net} pixels changent nettement, ${faible} à peine`,
        });
        if (etat.dedans && etat.taille > 0)
          constats.push({
            test: '10.6.1',
            cible: nom,
            verdict: etat.vus ? 'conforme' : 'échec',
            preuve: etat.vus
              ? `${etat.vus} points visibles sur ${etat.dedans}`
              : `au focus, les ${etat.dedans} points testés sont recouverts par un autre élément`,
          });

        if ((await suit(i, 'Tab')) || (await suit(i, 'Shift+Tab'))) {
          libres.add(i);
          constats.push({ test: '12.8.1', verdict: 'conforme', cible: nom, preuve: 'on en sort avec Tab ou Maj+Tab' });
          continue;
        }
        // Seconde condition du test : un autre moyen, à condition qu'il marche et soit annoncé.
        // L'aide peut n'apparaître qu'après avoir activé un lien « Comment sortir ? ».
        const TOUCHE = /(échap|\besc(ape)?\b|ctrl|control|touche|\bpress\b|appuye)/i;
        const lit = () => page.evaluate(() => document.body.innerText);
        let annonce = TOUCHE.test(await lit());
        if (!annonce) {
          await page.evaluate(() => {
            for (const e of window.__els) if (/(aide|comment|help|how|sortir|quitter)/i.test(e.innerText)) e.click();
          });
          await page.waitForTimeout(50);
          annonce = TOUCHE.test(await lit());
        }
        await page.evaluate((k) => window.__els[k]?.focus(), i);
        let sortie = '';
        for (const t of ['Escape', 'Control+m', 'Control+M']) {
          await page.keyboard.press(t);
          await page.waitForTimeout(30);
          if ((await ou()) === -1 || (await suitDepuisIci())) {
            sortie = t;
            break;
          }
        }
        constats.push({
          test: '12.8.1',
          cible: nom,
          verdict: !sortie ? 'échec' : annonce ? 'conforme' : 'échec',
          preuve: !sortie
            ? 'ni Tab, ni Maj+Tab, ni Échap ne permettent d’en sortir'
            : `on n’en sort qu’avec ${sortie}, ${annonce ? 'et la page l’annonce' : 'et rien ne l’annonce'}`,
        });
        async function suitDepuisIci(): Promise<boolean> {
          const d = await ou();
          for (let k = 0; k <= Math.min(n, 5); k++) {
            await page.keyboard.press('Tab');
            await page.waitForTimeout(15);
            const l = await ou();
            if (l === -1 || libres.has(l)) return true;
            if (l === d) return false;
          }
          return false;
        }
      }
    } finally {
      await page.close();
    }
    return constats;
  },
};
