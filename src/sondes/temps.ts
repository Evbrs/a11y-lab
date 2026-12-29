import type { Request } from 'playwright';
import { NOMME, type Constat, type Sonde } from '../commun.js';

const H20 = 20 * 3600;
const FIN_PAS_FINS = 40 * 60;
const PROLONGE = /(prolong|rester|continuer|encore|plus de temps|extend|stay|continue|more time|keep)/i;
const LIMITE = /(expir|délai|temps écoulé|session (terminée|close|ended)|time.?out|timed out|déconnect|logged out)/i;

/** Avance l'horloge de la page de 20 heures en quelques secondes et regarde ce que l'utilisateur perd en route. */
export const temps: Sonde = {
  nom: 'temps',
  tests: ['13.1.1', '13.1.2', '13.1.3', '13.1.4', '13.1.5'],
  async lance(ctx, url) {
    const essai = async (prolonger: boolean, pasFins: boolean) => {
      const page = await ctx.newPage();
      page.on('dialog', (d) => void d.dismiss().catch(() => {}));
      await page.clock.install();
      let naissance = 0,
        nav = '';
      page.on('framenavigated', (f) => {
        if (f === page.mainFrame() && naissance) nav = f.url();
      });
      const rep = await page.goto(url, { waitUntil: 'commit' });
      // Lu dans le code source reçu : une redirection immédiate a déjà quitté la page.
      const source =
        (await Promise.race([rep?.text().catch(() => null) ?? null, new Promise<null>((r) => setTimeout(() => r(null), 2500))])) ??
        (await ctx.request
          .get(url)
          .then((r) => r.text())
          .catch(() => ''));
      const metas = [...source.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/gi)]
        .map((m) => /content\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[0]))
        .map((m) => m?.[1] ?? m?.[2] ?? '');
      if (metas.some((m) => /^\s*\d/.test(m))) {
        await page.close();
        return { metas, avert: null, clics: 0, fin: null, t: 0 };
      }
      await page.waitForLoadState('load');
      await page.evaluate(NOMME);
      naissance = 1;
      const lit = () =>
        page.evaluate(() => {
          const vu = (e: Element) => (e as HTMLElement).checkVisibility({ visibilityProperty: true });
          return {
            controles: [...document.querySelectorAll<HTMLButtonElement>('a[href],button,input,select,textarea')]
              .filter((e) => vu(e) && !e.disabled)
              .map((e) => window.__nom(e)),
            texte: document.body.innerText,
          };
        });
      const parties = new Set<Request>();
      let attente = 0;
      page.on('request', (r) => {
        if (/^(fetch|xhr)$/.test(r.resourceType())) parties.add(r);
      });
      page.on('requestfinished', (r) => parties.delete(r));
      page.on('requestfailed', (r) => parties.delete(r));
      const debut = await lit();
      let t = 0,
        avert: { a: number; nom: string } | null = null,
        clics = 0,
        fin: { a: number; quoi: string } | null = null;
      // Pas fins pendant 40 min, là où vivent les sessions ; puis des sauts jusqu'à 20 h.
      const pas = [
        ...Array<number>(24).fill(5),
        ...Array<number>(76).fill(30),
        ...(pasFins ? Array<number>(1160).fill(60) : Array<number>(39).fill(1800)),
      ];
      for (const s of pas) {
        parties.clear();
        await (s >= 60 ? page.clock.fastForward(s * 1000) : page.clock.runFor(s * 1000));
        t += s;
        // Une session se prolonge souvent par un échange avec le serveur : on lui laisse le temps de répondre.
        for (const d = Date.now(); parties.size && Date.now() - d < 500 && attente < 10000;) {
          await new Promise((r) => setTimeout(r, 10));
          attente += 10;
        }
        if (nav) {
          fin = { a: t, quoi: `la page part vers ${nav}` };
          break;
        }
        const la = await lit().catch(() => null);
        if (!la) {
          fin = { a: t, quoi: 'la page a été remplacée' };
          break;
        }
        const nouveau = la.controles.find((c) => !debut.controles.includes(c) && PROLONGE.test(c));
        if (nouveau && !avert) avert = { a: t, nom: nouveau };
        if (nouveau && prolonger && clics < 12) {
          clics++;
          await page.evaluate(
            (nom) => [...document.querySelectorAll<HTMLElement>('a[href],button,input')].find((e) => window.__nom(e) === nom)?.click(),
            nouveau,
          );
          continue;
        }
        const perdus = debut.controles.filter((c) => !la.controles.includes(c));
        if (debut.controles.length && perdus.length === debut.controles.length && !nouveau) {
          fin = { a: t, quoi: 'tous les contrôles de départ ont disparu ou sont désactivés' };
          break;
        }
        if (LIMITE.test(la.texte) && !LIMITE.test(debut.texte) && !nouveau) {
          fin = { a: t, quoi: 'un message annonce la fin du délai' };
          break;
        }
      }
      await page.close();
      return { metas, avert, clics, fin, t };
    };
    const out: Constat[] = [];
    let un = await essai(false, false);
    // Un grand saut ressemble à un ordinateur en veille : la page n'a pas pu prolonger sa session. On confirme pas à pas.
    const tardif = (un.fin?.a ?? 0) > FIN_PAS_FINS;
    if (tardif) un = await essai(false, true);
    for (const m of un.metas) {
      // Seule la première balise valide compte pour le navigateur ; un délai de 0 est immédiat.
      const r = /^\s*(\d+)(?:\.\d*)?\s*(?:[;,\s]\s*(?:url\s*=\s*)?(.*))?$/i.exec(m);
      if (!r) continue;
      const s = Number(r[1]),
        vers = r[2]?.trim();
      const ok = s === 0 || (!vers && s >= H20); // le RGAA veut une redirection immédiate, sans l'exception des 20 h
      out.push({
        test: vers ? '13.1.2' : '13.1.1',
        verdict: ok ? 'conforme' : 'échec',
        cible: '<meta http-equiv="refresh">',
        preuve: `${vers ? 'redirection' : 'rafraîchissement'} après ${s} s`,
      });
      return out;
    }
    const test = (q: string) => (q.startsWith('la page') ? '13.1.3' : '13.1.5');
    if (!un.fin)
      return [{ test: '13.1.5', verdict: 'conforme', cible: 'page', preuve: '20 heures simulées, rien n’est retiré à l’utilisateur' }];
    const delai = un.fin.a < 120 ? `${un.fin.a} s` : `${Math.round(un.fin.a / 60)} min`;
    if (!un.avert)
      return [{ test: test(un.fin.quoi), verdict: 'échec', cible: 'page', preuve: `après ${delai}, sans avertissement : ${un.fin.quoi}` }];
    const marge = un.fin.a - un.avert.a;
    const deux = await essai(true, tardif);
    const repousse = !deux.fin || deux.fin.a >= un.fin.a * 2;
    out.push({
      test: test(un.fin.quoi),
      cible: un.avert.nom,
      verdict: marge >= 20 && repousse ? 'conforme' : 'échec',
      preuve: `avertissement ${marge} s avant la fin (${delai}) ; en activant ce bouton, la limite ${repousse ? 'est repoussée' : 'n’est pas repoussée'}`,
    });
    return out;
  },
};
