import { PNG } from 'pngjs';
import { lum, ouvre, trouveControles, type Constat, type Sonde } from '../commun.js';

const DUREE = 7500,
  L = 1280,
  H = 720,
  REDUIT = 320;
const PAUSE = /(pause|stop|arrêt|arret|suspend|figer|masquer|hide)/i;

/** Filme la page et mesure ce qui bouge encore après 5 s et ce qui flashe, quelle que soit la technique (CSS, GIF, canvas, vidéo). */
export const mouvement: Sonde = {
  nom: 'mouvement',
  tests: ['13.8.1', '13.8.2', '13.8.3', '13.9.1'],
  async lance(ctx, url) {
    const page = await ouvre(ctx, url);
    const cdp = await ctx.newCDPSession(page);
    const film = async (ms: number) => {
      const images: { t: number; d: string }[] = [];
      const recoit = (e: { data: string; metadata: { timestamp?: number }; sessionId: number }) => {
        images.push({ t: (e.metadata.timestamp ?? 0) * 1000, d: e.data });
        void cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => {});
      };
      cdp.on('Page.screencastFrame', recoit);
      await cdp.send('Page.startScreencast', {
        format: 'png',
        maxWidth: REDUIT,
        maxHeight: Math.round((REDUIT * H) / L),
        everyNthFrame: 1,
      });
      await page.waitForTimeout(ms);
      await cdp.send('Page.stopScreencast');
      cdp.off('Page.screencastFrame', recoit);
      return images.map((i) => {
        const p = PNG.sync.read(Buffer.from(i.d, 'base64'));
        const l = new Float32Array(p.width * p.height);
        for (let k = 0; k < l.length; k++) l[k] = lum(p, k * 4);
        return { t: i.t, l };
      });
    };
    /** Instants où l'image change réellement. */
    const change = (f: { t: number; l: Float32Array }[]) =>
      f
        .slice(1)
        .filter((x, i) => {
          let n = 0;
          for (let k = 0; k < x.l.length; k++) if (Math.abs(x.l[k]! - f[i]!.l[k]!) > 0.02 && ++n >= 3) return true;
          return false;
        })
        .map((x) => x.t);
    const out: Constat[] = [];
    try {
      const f = await film(DUREE);
      const t0 = f[0]?.t ?? 0;
      // Flash général : deux variations opposées de luminance d'au moins 0,1, la plus sombre sous 0,8.
      const taille = f[0]?.l.length ?? 0;
      let surface = 0,
        pire = 0;
      const echelle = (L * H) / Math.max(1, taille);
      for (let k = 0; k < taille; k++) {
        let ext = f[0]!.l[k]!,
          sens = 0;
        const bascules: number[] = [];
        for (const x of f) {
          const v = x.l[k]!;
          if ((sens >= 0 && v > ext) || (sens <= 0 && v < ext)) {
            if (sens) {
              ext = v;
              continue;
            }
          }
          if (Math.abs(v - ext) >= 0.1 && Math.min(v, ext) < 0.8) {
            sens = v > ext ? 1 : -1;
            ext = v;
            bascules.push(x.t);
          }
        }
        let max = 0;
        for (let i = 0, j = 0; j < bascules.length; j++) {
          while (bascules[j]! - bascules[i]! > 1000) i++;
          max = Math.max(max, Math.floor((j - i + 1) / 2));
        }
        if (max > 3) surface += echelle;
        pire = Math.max(pire, max);
      }
      const quoi = await page.evaluate(() =>
        document.getAnimations().length ? 'css' : document.querySelector('img,video,canvas,svg animate') ? 'media' : 'script',
      );
      const testFlash = quoi === 'css' ? '13.8.3' : quoi === 'media' ? '13.8.1' : '13.8.2';
      if (pire > 3)
        out.push({
          test: testFlash,
          verdict: surface > 21824 ? 'échec' : 'conforme',
          cible: 'page',
          preuve: `${pire} flashs par seconde sur ${Math.round(surface)} px² (limite : 3 par seconde ou 21 824 px²)`,
        });
      else out.push({ test: testFlash, verdict: 'conforme', cible: 'page', preuve: `au plus ${pire} flash par seconde` });

      const tardifs = change(f).filter((t) => t - t0 > 5400);
      const frequence = await page.evaluate(() => /fréquence|frequency|vitesse|speed/i.test(document.body.innerText));
      if (tardifs.length < 2) {
        out.push({ test: '13.9.1', verdict: 'conforme', cible: 'page', preuve: 'plus rien ne bouge après 5 secondes' });
        return out;
      }
      const boutons = (await trouveControles(page, PAUSE)).slice(0, 4);
      for (const b of boutons) {
        await page
          .locator(b.sel)
          .click({ timeout: 1500 })
          .catch(() => {});
        await page.mouse.move(0, 0);
        await page.waitForTimeout(600);
        if (change(await film(2500)).length < 2) {
          out.push({
            test: '13.9.1',
            verdict: 'conforme',
            cible: `« ${b.nom} »`,
            preuve: 'le mouvement dure plus de 5 s, mais ce bouton l’arrête vraiment',
          });
          return out;
        }
      }
      out.push({
        test: '13.9.1',
        verdict: frequence ? 'à vérifier' : 'échec',
        cible: 'page',
        preuve: `le mouvement continue après 5 s ; ${boutons.length ? `« ${boutons[0]!.nom} » ne l’arrête pas` : 'aucun bouton pour l’arrêter'}`,
      });
    } finally {
      await page.close();
    }
    return out;
  },
};
