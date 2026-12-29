import { contraste, lum, luminance, NOMME, ouvre, photo, type Constat, type Sonde } from '../commun.js';

type Texte = { nom: string; x: number; y: number; l: number; h: number; px: number; gras: boolean; c: [number, number, number, number] };

/** Mesure le contraste sur les pixels réellement affichés (dégradés, photos), et les liens signalés par la seule couleur. */
export const couleurs: Sonde = {
  nom: 'couleurs',
  tests: ['3.1.7', '3.2.1', '3.2.2', '3.2.3', '3.2.4'],
  async lance(ctx, url) {
    const page = await ouvre(ctx, url);
    const out: Constat[] = [];
    try {
      await page.evaluate(NOMME);
      const textes: Texte[] = await page.evaluate(() => {
        const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
        const rgba = (c: string): [number, number, number, number] => {
          cv.clearRect(0, 0, 1, 1);
          cv.fillStyle = c;
          cv.fillRect(0, 0, 1, 1);
          const d = cv.getImageData(0, 0, 1, 1).data;
          return [d[0]!, d[1]!, d[2]!, d[3]! / 255];
        };
        const l = [],
          noeuds: Node[] = [];
        const descend = (r: Node) => {
          const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
          for (let n = w.nextNode(); n; n = w.nextNode()) {
            if (n.nodeType === 3) noeuds.push(n);
            else if ((n as Element).shadowRoot) descend((n as Element).shadowRoot!);
          }
        };
        descend(document.body);
        const inactifs = new Set(
          [...document.querySelectorAll('[aria-disabled=true][aria-labelledby],:disabled[aria-labelledby]')].flatMap((e) =>
            e.getAttribute('aria-labelledby')!.split(/\s+/),
          ),
        );
        for (const n of noeuds) {
          const e = n.parentElement ?? ((n.getRootNode() as ShadowRoot).host as HTMLElement);
          if (!e) continue;
          // Un seul caractère nommé autrement (« X » pour Fermer) est une icône : critère 3.3, pas 3.2.
          if (n.textContent!.trim().length === 1 && e.closest('[aria-label]')) continue;
          if ([...inactifs].some((i) => e.closest('#' + CSS.escape(i)))) continue;
          if (
            !n.textContent?.trim() ||
            !/[\p{L}\p{N}]/u.test(n.textContent) ||
            !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })
          )
            continue;
          if (e.closest('script,style,noscript,svg,:disabled,[aria-disabled=true]')) continue;
          const lab = e.closest('label');
          if (lab?.control && (lab.control as HTMLInputElement).disabled) continue;
          const s = getComputedStyle(e),
            g = document.createRange();
          g.selectNodeContents(n);
          let o = 1;
          for (let p: Element | null = e; p; p = p.parentElement) o *= Number(getComputedStyle(p).opacity);
          const c = rgba(s.webkitTextFillColor || s.color);
          c[3] *= o;
          for (const r of g.getClientRects()) {
            // Partie du texte réellement affichée : un texte réservé aux lecteurs d'écran (rogné à 1 px, hors page) n'a pas de contraste.
            let [x1, y1, x2, y2] = [r.left, r.top, r.right, r.bottom];
            for (let p: Element | null = e; p && p !== document.documentElement; p = p.parentElement) {
              const q = getComputedStyle(p),
                b = p.getBoundingClientRect();
              if (
                /inset\((50|100)%/.test(q.clipPath) ||
                (q.position === 'absolute' && /rect\((0|1)px[, ]+(0|1)px[, ]+(0|1)px[, ]+(0|1)px\)/.test(q.clip))
              ) {
                x2 = x1;
                break;
              }
              if (q.overflowX !== 'visible' && q.display !== 'inline' && p !== document.body) {
                x1 = Math.max(x1, b.left);
                x2 = Math.min(x2, b.right);
                y1 = Math.max(y1, b.top);
                y2 = Math.min(y2, b.bottom);
              }
              if (q.position === 'fixed') break;
            }
            if (x2 - x1 <= 2 || y2 - y1 <= 2 || x2 + scrollX <= 0 || y2 + scrollY <= 0) continue;
            l.push({
              nom: window.__nom(e),
              x: x1 + scrollX,
              y: y1 + scrollY,
              l: x2 - x1,
              h: y2 - y1,
              px: parseFloat(s.fontSize),
              gras: Number(s.fontWeight) >= 700,
              c,
            });
          }
        }
        return l.slice(0, 400);
      });
      const avec = await photo(page, true);
      const st = await page.addStyleTag({
        content:
          '*,*::before,*::after{color:transparent!important;-webkit-text-fill-color:transparent!important;text-decoration-color:transparent!important;transition:none!important}',
      });
      await page.evaluate(() =>
        document.querySelectorAll<HTMLElement>('*').forEach((e) => {
          if (e.shadowRoot) {
            const s = document.createElement('style');
            s.dataset.lab = '';
            s.textContent = '*{color:transparent!important;-webkit-text-fill-color:transparent!important}';
            e.shadowRoot.append(s);
          }
        }),
      );
      const sans = await photo(page, true);
      await st.evaluate((e) => (e as Element).remove());
      await page.evaluate(() =>
        document.querySelectorAll('*').forEach((e) => {
          if (e.shadowRoot) e.shadowRoot.querySelector('style[data-lab]')?.remove();
        }),
      );
      for (const t of textes) {
        const grand = t.gras ? t.px >= 18.5 : t.px >= 24,
          seuil = grand ? 3 : 4.5;
        const test = t.gras ? (grand ? '3.2.4' : '3.2.2') : grand ? '3.2.3' : '3.2.1';
        const rapports: number[] = [];
        for (let y = Math.max(0, Math.floor(t.y)); y < Math.min(avec.height, t.y + t.h); y++)
          for (let x = Math.max(0, Math.floor(t.x)); x < Math.min(avec.width, t.x + t.l); x++) {
            const i = (y * avec.width + x) * 4;
            if (
              Math.abs(avec.data[i]! - sans.data[i]!) +
                Math.abs(avec.data[i + 1]! - sans.data[i + 1]!) +
                Math.abs(avec.data[i + 2]! - sans.data[i + 2]!) <
              6
            )
              continue;
            const m = (k: 0 | 1 | 2) => t.c[k] * t.c[3] + sans.data[i + k]! * (1 - t.c[3]);
            rapports.push(contraste(luminance(m(0), m(1), m(2)), lum(sans, i)));
          }
        if (rapports.length < 5) {
          // même couleur que le fond, ou recouvert
          if (t.c[3] > 0.05)
            out.push({ test, verdict: 'à vérifier', cible: t.nom, preuve: 'texte présent dans le code mais aucun pixel visible' });
          continue;
        }
        rapports.sort((a, b) => a - b);
        const p = (q: number) => rapports[Math.floor(q * (rapports.length - 1))]!;
        // Arrondi vers le bas : 4,498 ne doit pas s'afficher 4,50.
        const [bas, haut] = [p(0.1), p(0.95)].map((x) => (Math.floor(x * 100) / 100).toFixed(2).replace('.', ','));
        out.push({
          test,
          cible: t.nom,
          verdict: p(0.1) >= seuil ? 'conforme' : 'échec',
          preuve: `contraste mesuré : ${bas === haut ? `${bas}:1` : `de ${bas}:1 à ${haut}:1 selon l’endroit`} ; minimum exigé ${String(seuil).replace('.', ',')}:1`,
        });
      }
      const liens = await page.evaluate(() => {
        const cs = (e: Element) => {
          const s = getComputedStyle(e);
          return {
            d: s.textDecorationLine,
            g: s.fontWeight,
            i: s.fontStyle,
            f: s.backgroundColor + s.backgroundImage,
            b: s.borderBottomWidth + s.borderBottomStyle,
            o: s.outlineStyle + s.outlineWidth,
            bs: s.boxShadow,
            t: s.fontSize,
            c: s.color,
          };
        };
        window.__els = [...document.querySelectorAll<HTMLElement>('p a[href],li a[href],td a[href],dd a[href]')].filter((a) => {
          const p = a.closest('p,li,td,dd')!;
          const reste = (p.textContent ?? '').replace(a.textContent ?? '', '').trim();
          return reste.length > 15 && !a.closest('nav') && !a.querySelector('img,svg') && a.checkVisibility();
        });
        return window.__els.map((a) => ({ nom: window.__nom(a), a: cs(a), p: cs(a.closest('p,li,td,dd')!) }));
      });
      const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
      const forme = (s: Record<string, string>) => [s.d, s.g, s.i, s.f, s.b, s.o, s.bs, s.t].join('|');
      const style = (i: number) =>
        page.evaluate((k) => {
          const s = getComputedStyle(window.__els[k]!);
          return {
            d: s.textDecorationLine,
            g: s.fontWeight,
            i: s.fontStyle,
            f: s.backgroundColor + s.backgroundImage,
            b: s.borderBottomWidth + s.borderBottomStyle,
            o: s.outlineStyle + s.outlineWidth,
            bs: s.boxShadow,
            t: s.fontSize,
          };
        }, i);
      for (const [i, l] of liens.entries()) {
        const { a, p } = l;
        if (a.d !== p.d || a.g !== p.g || a.i !== p.i || a.t !== p.t || a.f !== p.f || a.b !== p.b || a.bs !== p.bs) {
          out.push({ test: '3.1.7', verdict: 'conforme', cible: l.nom, preuve: 'le lien se distingue autrement que par la couleur' });
          continue;
        }
        const [x, y] = [rgb(a.c), rgb(p.c)],
          r = contraste(luminance(x[0]!, x[1]!, x[2]!), luminance(y[0]!, y[1]!, y[2]!));
        await page.mouse.move(0, 0);
        await page.keyboard.press('Shift');
        await page.locator('a[href]').first().count();
        const h = await page.evaluateHandle((k) => window.__els[k]!, i);
        await h
          .asElement()!
          .hover({ timeout: 1000 })
          .catch(() => {});
        await page.waitForTimeout(250);
        const survol = forme(await style(i)) !== forme(a);
        await page.mouse.move(0, 0);
        await page.keyboard.press('Tab');
        await h.asElement()!.focus();
        await page.waitForTimeout(250);
        const focus = forme(await style(i)) !== forme(a);
        out.push({
          test: '3.1.7',
          cible: l.nom,
          verdict: r >= 3 && survol && focus ? 'conforme' : 'échec',
          preuve: `signalé par la seule couleur ; contraste avec le texte ${r.toFixed(2)} (3 exigé), indice au survol : ${survol ? 'oui' : 'non'}, au focus : ${focus ? 'oui' : 'non'}`,
        });
      }
    } finally {
      await page.close();
    }
    return out;
  },
};
