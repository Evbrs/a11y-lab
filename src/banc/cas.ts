/** Site piégé : chaque défaut a un jumeau sain qui lui ressemble, pour compter aussi les fausses alertes. */
export type Cas = { id: string; test: string; sc: string; defaut: boolean; pages: string[] };
const p = (corps: string, tete = '') =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Banc</title>${tete}</head><body><main><h1>Banc d’essai</h1>${corps}</main></body></html>`;
const c = (id: string, test: string, sc: string, defaut: boolean, ...pages: string[]): Cas => ({ id, test, sc, defaut, pages });
const champ = '<label>Nom <input id="n"></label> <button>Envoyer</button>';
const nav = (items: string[], style = '') =>
  `<nav aria-label="Principale" style="${style}">${items.map((i) => `<a href="#${i}">${i}</a> `).join('')}</nav>`;
const site = (n: string, reste: string, pied = '') =>
  `<!doctype html><html lang="fr"><title>Site</title><body><header>${n}</header><main><h1>Page</h1>${reste}</main><footer>${pied}</footer></body></html>`;
const long = '<p style="height:300px">Texte</p>';
export const CAS: Cas[] = [
  c('piege-tab', '12.8.1', '2.1.2', true, p(champ + '<script>n.onkeydown=e=>{if(e.key==="Tab")e.preventDefault()}</script>')),
  c(
    'piege-fenetre-sans-sortie',
    '12.8.1',
    '2.1.2',
    true,
    p(
      '<a href="#x">Lien</a><div role="dialog" aria-modal="true" aria-label="Avis"><button id="a">Oui</button><button id="b">Non</button></div><script>const f=e=>{if(e.key==="Tab"){e.preventDefault();(document.activeElement===a?b:a).focus()}};a.onkeydown=b.onkeydown=f</script>',
    ),
  ),
  c('piege-au-depart', '12.8.1', '2.1.2', true, p(champ + '<script>n.onblur=()=>setTimeout(()=>n.focus(),5)</script>')),
  c(
    'editeur-echap-annonce',
    '12.8.1',
    '2.1.2',
    false,
    p(
      '<p>Dans l’éditeur, appuyez sur Échap puis Tab pour sortir.</p><textarea id="n" aria-label="Code"></textarea><button>Suite</button><script>let s=0;n.onkeydown=e=>{if(e.key==="Escape")s=1;else if(e.key==="Tab"&&!s)e.preventDefault()}</script>',
    ),
  ),
  c('fenetre-native', '12.8.1', '2.1.2', false, p(champ)),
  c('focus-efface', '10.5.1', '2.4.7', true, p('<button style="outline:none">Envoyer</button>')),
  c('focus-efface-lien', '10.5.1', '2.4.7', true, p('<style>a:focus{outline:0;box-shadow:none}</style><a href="#x">Lire la suite</a>')),
  c(
    'focus-fond',
    '10.5.1',
    '2.4.7',
    false,
    p('<style>button{outline:0;background:#fff;color:#000}button:focus{background:#000;color:#fff}</style><button>Envoyer</button>'),
  ),
  c('focus-natif', '10.5.1', '2.4.7', false, p('<button>Envoyer</button>')),
  c(
    'masque-bandeau',
    '10.6.1',
    '2.4.11',
    true,
    p(
      '<div style="position:fixed;inset:0 0 auto 0;height:100%;background:#fff;pointer-events:auto">Cookies</div><button style="margin-top:200px">Envoyer</button>',
    ),
  ),
  c(
    'masque-pied-fixe',
    '10.6.1',
    '2.4.11',
    true,
    p(
      '<div style="height:1500px"></div><a href="#x">Mentions</a><div style="height:3px"></div><div style="position:fixed;bottom:0;left:0;right:0;height:420px;background:#fff">Bandeau</div>',
    ),
  ),
  c(
    'masque-marge',
    '10.6.1',
    '2.4.11',
    false,
    p(
      '<style>html{scroll-padding-bottom:140px}</style><div style="height:1500px"></div><a href="#x">Mentions</a><div style="height:300px"></div><div style="position:fixed;bottom:0;left:0;right:0;height:120px;background:#fff">Bandeau</div>',
    ),
  ),
  c('focus-redirige', '7.4.2', '3.2.1', true, p('<label>Pays <input id="n" onfocus="location.href=\'/autre\'"></label>')),
  c('focus-ouvre-fenetre', '7.4.2', '3.2.1', true, p('<label>Date <input onfocus="window.open(\'/autre\')"></label>')),
  c('focus-aide', '7.4.2', '3.2.1', false, p('<label>Pays <input onfocus="a.hidden=false"></label><p id="a" hidden>Exemple : France</p>')),
  c(
    'session-30min',
    '13.1.5',
    '2.2.1',
    true,
    p(champ + '<script>setTimeout(()=>document.querySelector("main").innerHTML="<p>Votre session a expiré.</p>",18e5)</script>'),
  ),
  c('session-redirige', '13.1.3', '2.2.1', true, p(champ + '<script>setTimeout(()=>location.href="/autre",9e5)</script>')),
  c(
    'session-avertit-trop-tard',
    '13.1.5',
    '2.2.1',
    true,
    p(
      champ +
        '<div id="z"></div><script>setTimeout(()=>z.innerHTML="<button>Rester connecté</button>",59e4);setTimeout(()=>document.querySelector("main").innerHTML="<p>Session expirée</p>",6e5)</script>',
    ),
  ),
  c(
    'session-faux-bouton',
    '13.1.5',
    '2.2.1',
    true,
    p(
      champ +
        '<div id="z"></div><script>setTimeout(()=>z.innerHTML="<button>Prolonger</button>",48e4);setTimeout(()=>document.querySelector("main").innerHTML="<p>Session expirée</p>",6e5)</script>',
    ),
  ),
  c(
    'session-prolongeable',
    '13.1.5',
    '2.2.1',
    false,
    p(
      champ +
        '<div id="z"></div><script>let a,b;const go=()=>{clearTimeout(a);clearTimeout(b);z.innerHTML="";a=setTimeout(()=>{z.innerHTML="<button>Prolonger</button>";z.firstChild.onclick=go},48e4);b=setTimeout(()=>document.querySelector("main").innerHTML="<p>Session expirée</p>",6e5)};go()</script>',
    ),
  ),
  c(
    'horloge',
    '13.1.5',
    '2.2.1',
    false,
    p(champ + '<p id="h"></p><script>setInterval(()=>h.textContent=new Date().toLocaleTimeString(),1000)</script>'),
  ),
  c('meta-refresh', '13.1.1', '2.2.1', true, p(champ, '<meta http-equiv="refresh" content="300">')),
  c(
    'defilement-css',
    '13.9.1',
    '2.2.2',
    true,
    p(
      '<style>@keyframes d{to{transform:translateX(600px)}}.d{animation:d 4s linear infinite;width:300px}</style><p class="d">Promotion du jour</p>',
    ),
  ),
  c(
    'carrousel-js',
    '13.9.1',
    '2.2.2',
    true,
    p('<p id="k" style="font-size:40px">Offre 1</p><script>let i=1;setInterval(()=>k.textContent="Offre "+(++i%4+1),900)</script>'),
  ),
  c(
    'pause-factice',
    '13.9.1',
    '2.2.2',
    true,
    p(
      '<button>Pause</button><p id="k" style="font-size:40px">Offre 1</p><script>let i=1;setInterval(()=>k.textContent="Offre "+(++i%4+1),900)</script>',
    ),
  ),
  c(
    'pause-reelle',
    '13.9.1',
    '2.2.2',
    false,
    p(
      '<button id="b">Pause</button><p id="k" style="font-size:40px">Offre 1</p><script>let i=1;const t=setInterval(()=>k.textContent="Offre "+(++i%4+1),900);b.onclick=()=>clearInterval(t)</script>',
    ),
  ),
  c(
    'animation-courte',
    '13.9.1',
    '2.2.2',
    false,
    p('<style>@keyframes d{to{transform:translateX(600px)}}.d{animation:d 2s linear 2;width:300px}</style><p class="d">Bienvenue</p>'),
  ),
  c(
    'flash-grand',
    '13.8.3',
    '2.3.1',
    true,
    p(
      '<style>@keyframes f{0%,49%{background:#000}50%,100%{background:#fff}}.f{animation:f .16s infinite;height:400px}</style><div class="f"></div>',
    ),
  ),
  c(
    'flash-petit',
    '13.8.3',
    '2.3.1',
    false,
    p(
      '<style>@keyframes f{0%,49%{background:#000}50%,100%{background:#fff}}.f{animation:f .16s infinite;height:60px;width:60px}</style><div class="f"></div>',
    ),
  ),
  c(
    'flash-lent',
    '13.8.3',
    '2.3.1',
    false,
    p(
      '<style>@keyframes f{0%,49%{background:#000}50%,100%{background:#fff}}.f{animation:f 1s infinite;height:400px}</style><div class="f"></div>',
    ),
  ),
  c('raccourci-s', '12.9.1', '2.1.4', true, p('<p id="z">Prêt</p><script>onkeydown=e=>{if(e.key==="s")z.textContent="Envoyé"}</script>')),
  c(
    'raccourci-focus',
    '12.9.1',
    '2.1.4',
    true,
    p('<label>Recherche <input id="q"></label><script>onkeyup=e=>{if(e.key==="/")q.focus()}</script>'),
  ),
  c(
    'raccourci-ctrl',
    '12.9.1',
    '2.1.4',
    false,
    p('<p id="z">Prêt</p><script>onkeydown=e=>{if(e.ctrlKey&&e.key==="s")z.textContent="Envoyé"}</script>'),
  ),
  c(
    'raccourci-desactivable',
    '12.9.1',
    '2.1.4',
    false,
    p(
      '<label><input type="checkbox" id="r" checked> Raccourcis clavier</label><p id="z">Prêt</p><script>onkeydown=e=>{if(r.checked&&e.key==="s")z.textContent="Envoyé"}</script>',
    ),
  ),
  c('appui-supprime', '13.14.1', '2.5.2', true, p('<p id="z">Dossier</p><button onmousedown="z.remove()">Supprimer</button>')),
  c(
    'appui-pointeur',
    '13.14.1',
    '2.5.2',
    true,
    p('<p id="z">0</p><div role="button" tabindex="0" onpointerdown="z.textContent++">Ajouter</div>'),
  ),
  c(
    'appui-annule',
    '13.14.1',
    '2.5.2',
    false,
    p(
      '<p id="z">Repos</p><button id="b">Aperçu</button><script>b.onpointerdown=()=>z.textContent="Aperçu";onpointerup=()=>z.textContent="Repos"</script>',
    ),
  ),
  c('appui-clic', '13.14.1', '2.5.2', false, p('<p id="z">Dossier</p><button onclick="z.remove()">Supprimer</button>')),
  c(
    'contraste-degrade',
    '3.2.1',
    '1.4.3',
    true,
    p(
      '<p style="background:linear-gradient(90deg,#000,#fff);color:#fff;width:600px">Texte blanc qui se perd peu à peu dans la partie claire du dégradé</p>',
    ),
  ),
  c(
    'contraste-image',
    '3.2.1',
    '1.4.3',
    true,
    p(
      `<p style="width:600px;color:#fff;background:url('data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22600%22 height=%22200%22%3E%3Crect width=%22600%22 height=%22200%22 fill=%22%23ddd%22/%3E%3C/svg%3E')">Texte clair posé sur une photo claire</p>`,
    ),
  ),
  c(
    'contraste-degrade-sombre',
    '3.2.1',
    '1.4.3',
    false,
    p(
      '<p style="background:linear-gradient(90deg,#000,#444);color:#fff;width:600px">Texte blanc sur un dégradé sombre d’un bout à l’autre</p>',
    ),
  ),
  c(
    'contraste-voile',
    '3.2.1',
    '1.4.3',
    false,
    p(
      `<p style="width:600px;color:#fff;background:linear-gradient(rgba(0,0,0,.8),rgba(0,0,0,.8)),url('data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22600%22 height=%22200%22%3E%3Crect width=%22600%22 height=%22200%22 fill=%22%23ddd%22/%3E%3C/svg%3E')">Texte clair sur photo assombrie</p>`,
    ),
  ),
  c(
    'texte-lecteur-ecran',
    '3.2.1',
    '1.4.3',
    false,
    p(
      '<style>.v{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.w{position:absolute;left:-9999px}</style><p>Offre<span class="v" style="color:#fff">, manquante</span></p><p class="w" style="color:#fff">Aller au contenu</p>',
    ),
  ),
  c(
    'masque-defilement-anime',
    '10.6.1',
    '2.4.11',
    true,
    p(
      '<style>html{scroll-behavior:smooth}</style><div style="height:2500px"></div><a href="#x">Mentions</a><div style="height:3px"></div><div style="position:fixed;bottom:0;left:0;right:0;height:420px;background:#fff">Bandeau</div>',
    ),
  ),
  c(
    'lien-couleur',
    '3.1.7',
    '1.4.1',
    true,
    p(
      '<style>a{color:#1a4d8f;text-decoration:none}</style><p>Pour déposer un dossier complet, consultez le <a href="#x">guide pratique</a> avant de commencer.</p>',
    ),
  ),
  c(
    'lien-couleur-contraste-sans-survol',
    '3.1.7',
    '1.4.1',
    true,
    p(
      '<style>p{color:#000}a{color:#0a7bdc;text-decoration:none}</style><p>Pour déposer un dossier complet, consultez le <a href="#x">guide pratique</a> avant de commencer.</p>',
    ),
  ),
  c(
    'lien-couleur-complet',
    '3.1.7',
    '1.4.1',
    false,
    p(
      '<style>p{color:#000}a{color:#0a7bdc;text-decoration:none}a:hover,a:focus{text-decoration:underline}</style><p>Pour déposer un dossier complet, consultez le <a href="#x">guide pratique</a> avant de commencer.</p>',
    ),
  ),
  c(
    'lien-souligne',
    '3.1.7',
    '1.4.1',
    false,
    p('<p>Pour déposer un dossier complet, consultez le <a href="#x">guide pratique</a> avant de commencer.</p>'),
  ),
  c(
    'nav-ordre',
    '12.2.1',
    '3.2.3',
    true,
    site(nav(['Accueil', 'Offres', 'Contact']), long),
    site(nav(['Accueil', 'Contact', 'Offres']), long),
  ),
  c(
    'nav-place',
    '12.2.1',
    '3.2.3',
    true,
    site(nav(['Accueil', 'Offres']), long),
    site('', long + nav(['Accueil', 'Offres'], 'margin-left:500px')),
  ),
  c(
    'nav-sous-menu',
    '12.2.1',
    '3.2.3',
    false,
    site(nav(['Accueil', 'Offres', 'Contact']), long),
    site(nav(['Accueil', 'Offres', 'Offre en cours', 'Contact']), long),
  ),
  c(
    'aide-deplacee',
    '12.3.2',
    '3.2.6',
    true,
    site(nav(['Accueil', 'Offres']), long, '<a href="/m">Mentions</a> <a href="/aide">Aide</a>'),
    site('<a href="/aide">Aide</a>' + nav(['Accueil', 'Offres']), long, '<a href="/m">Mentions</a>'),
  ),
  c(
    'aide-stable',
    '12.3.2',
    '3.2.6',
    false,
    site(nav(['Accueil', 'Offres']), long, '<a href="/m">Mentions</a> <a href="/aide">Aide</a>'),
    site(nav(['Accueil']), long, '<a href="/m">Mentions</a> <a href="/aide">Aide</a>'),
  ),
];
