import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

const PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Boutique de démonstration</title><style>
body{font:18px/1.5 system-ui,sans-serif;margin:0;color:#222}header{padding:20px 32px;background:#eef1f5}main{padding:16px 32px}
nav a{margin-right:20px}button{font:inherit;padding:10px 18px}.nu:focus{outline:none}.pale{color:#9aa0a6}
.balle{width:40px;height:40px;border-radius:50%;background:#c2410c;animation:va 1.2s infinite alternate}@keyframes va{to{transform:translateX(260px)}}
#code{width:260px;font:inherit}</style></head><body>
<header><nav aria-label="Principale"><a href="/">Accueil</a><a href="/contact">Contact</a></nav></header>
<main><h1>Boutique de démonstration</h1><p>Cette page contient des défauts volontaires.</p>
<div class="balle"></div>
<p class="pale">Livraison offerte dès 50 euros d’achat.</p>
<p><button class="nu">Ajouter au panier</button> <button id="vite">Acheter</button> <span id="etat"></span></p>
<p><label for="code">Code promo</label> <input id="code"></p>
<p><a href="/contact">Nous écrire</a></p><img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" width="40" height="40"></main>
<script>
document.querySelector('#vite').addEventListener('mousedown',()=>{document.querySelector('#etat').textContent='Commande envoyée';fetch('/commande',{method:'POST'}).catch(()=>{})});
document.querySelector('#code').addEventListener('keydown',(e)=>{if(e.key==='Tab')e.preventDefault()});
document.addEventListener('keydown',(e)=>{if(e.key==='s'&&e.target===document.body)document.querySelector('#etat').textContent='Recherche ouverte'});
setTimeout(()=>{document.querySelector('main').innerHTML='<h1>Session expirée</h1>'},600000);
</script></body></html>`;
const CONTACT = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Contact</title><style>body{font:18px/1.5 system-ui,sans-serif;margin:0;color:#222}header{padding:20px 32px;background:#eef1f5}main{padding:16px 32px}nav a{margin-right:20px}</style></head><body>
<header><nav aria-label="Principale"><a href="/contact">Contact</a><a href="/">Accueil</a></nav></header><main><h1>Contact</h1><p>Écris-nous à la boutique.</p></main></body></html>`;

/** Petit site piégé, servi sur ce seul ordinateur, pour essayer l'outil sans avoir de site à lui donner. */
export async function demo(): Promise<{ url: string; recus: string[]; ferme: () => void }> {
  const recus: string[] = [];
  const serveur = createServer((q, r) => {
    if (q.method !== 'GET') recus.push(`${q.method} ${q.url}`);
    const corps = q.url === '/' ? PAGE : q.url === '/contact' ? CONTACT : null;
    r.writeHead(corps ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' }).end(corps ?? 'introuvable');
  });
  await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
  return {
    url: `http://127.0.0.1:${(serveur.address() as AddressInfo).port}/`,
    recus,
    ferme: () => {
      serveur.close();
      serveur.closeAllConnections();
    },
  };
}
