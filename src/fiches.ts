/** Nos mots pour chaque test sondé : ce qui ne va pas, pour qui, et par où commencer. Le texte officiel est en lien dans le rapport. */
export type Fiche = { titre: string; pourquoi: string; piste: string };

const contraste = (taille: string, ratio: string): Fiche => ({
  titre: `Contraste du texte (${taille})`,
  pourquoi: 'Un texte trop pâle est illisible avec une vue basse, ou en plein soleil.',
  piste: `Foncer le texte ou éclaircir le fond pour atteindre ${ratio}. Sur une photo, poser un voile uni sous le texte.`,
});
const flash = (origine: string): Fiche => ({
  titre: `Flashs (${origine})`,
  pourquoi: 'Plus de trois flashs par seconde peuvent provoquer une crise d’épilepsie.',
  piste: 'Supprimer l’effet, le ralentir sous trois flashs par seconde, ou réduire nettement sa surface.',
});
const delai = (titre: string, piste: string): Fiche => ({
  titre,
  pourquoi: 'Une personne qui lit ou tape lentement perd son travail avant d’avoir fini.',
  piste,
});

export const FICHES: Record<string, Fiche> = {
  '3.1.7': {
    titre: 'Liens reconnaissables sans la couleur',
    pourquoi: 'Une personne daltonienne ne voit pas qu’un mot du paragraphe est un lien.',
    piste: 'Souligner les liens placés dans du texte.',
  },
  '3.2.1': contraste('normal', '4,5:1'),
  '3.2.2': contraste('gras, petit', '4,5:1'),
  '3.2.3': contraste('grand', '3:1'),
  '3.2.4': contraste('gras, grand', '3:1'),
  '7.4.2': {
    titre: 'Pas de surprise à la prise de focus',
    pourquoi: 'Au clavier, atteindre un élément ne doit pas changer de page ni ouvrir une fenêtre.',
    piste: 'Déclencher l’action au clic ou à la touche Entrée, jamais sur l’événement « focus ».',
  },
  '10.5.1': {
    titre: 'Focus visible',
    pourquoi: 'Sans repère visible, une personne au clavier ne sait pas où elle se trouve.',
    piste: 'Retirer « outline: none », ou le remplacer par un contour net avec :focus-visible.',
  },
  '10.6.1': {
    titre: 'Élément actif non masqué',
    pourquoi: 'L’élément sélectionné au clavier est caché, souvent par un en-tête ou un bandeau fixe.',
    piste: 'Ajouter scroll-padding-top et scroll-padding-bottom à la hauteur des barres fixes.',
  },
  '12.2.1': {
    titre: 'Navigation à la même place',
    pourquoi: 'Un menu qui bouge d’une page à l’autre oblige à tout chercher de nouveau.',
    piste: 'Utiliser le même composant de navigation, dans le même ordre, sur toutes les pages.',
  },
  '12.3.2': {
    titre: 'Aide à la même place',
    pourquoi: 'Une personne qui a besoin d’aide doit la retrouver au même endroit partout.',
    piste: 'Garder le lien d’aide ou de contact dans le même ordre sur toutes les pages.',
  },
  '12.8.1': {
    titre: 'Piège au clavier',
    pourquoi: 'Au clavier, on entre dans l’élément et on ne peut plus en sortir.',
    piste: 'Laisser passer Tab et Maj+Tab, fermer les fenêtres avec Échap, ou annoncer la touche de sortie.',
  },
  '12.9.1': {
    titre: 'Raccourcis à une seule touche',
    pourquoi: 'La dictée vocale envoie des lettres : chacune peut déclencher une action non voulue.',
    piste: 'Ajouter un réglage pour couper ces raccourcis, ou exiger Ctrl ou Alt.',
  },
  '13.1.1': delai('Rafraîchissement automatique', 'Retirer la balise « meta refresh » et proposer un bouton pour actualiser.'),
  '13.1.2': delai('Redirection par balise', 'Rediriger côté serveur, ou immédiatement (délai de 0).'),
  '13.1.3': delai('Redirection par script', 'Prévenir au moins 20 secondes avant, avec un bouton qui repousse vraiment la limite.'),
  '13.1.4': delai('Fin de session', 'Prévenir avant la fin et permettre de prolonger la session.'),
  '13.1.5': delai('Limite de temps', 'Supprimer la limite, ou prévenir au moins 20 secondes avant avec un bouton pour la repousser.'),
  '13.8.1': flash('image ou vidéo'),
  '13.8.2': flash('script'),
  '13.8.3': flash('style CSS'),
  '13.9.1': {
    titre: 'Mouvement contrôlable',
    pourquoi: 'Un contenu qui bouge sans arrêt empêche certaines personnes de lire le reste.',
    piste: 'Arrêter le mouvement avant 5 secondes, ou ajouter un bouton « Pause » qui fige vraiment l’image.',
  },
  '13.14.1': {
    titre: 'Clic annulable',
    pourquoi: 'Avec un tremblement, on appuie souvent à côté : il faut pouvoir relâcher ailleurs pour annuler.',
    piste: 'Agir au relâchement (événement « click »), pas à l’appui (« mousedown », « pointerdown », « touchstart »).',
  },
};
