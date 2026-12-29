# Recherche et mesures

But : couvrir le plus possible des 126 critères web (292 tests) du [RGAA 5](https://rgaa5.accessibilite.numerique.gouv.fr/), publié en version bêta le 17 décembre 2026, y compris ceux qu'aucun outil courant ne vérifie.

## Principes
1. **Essayer plutôt que lire le code.** Une sonde agit comme une personne (touche, clic, attente), puis observe ce qui a changé.
2. **Une preuve par constat.** Ce qui a été fait, ce qui a été vu.
3. **Le doute se dit.** Trois verdicts : `échec`, `conforme`, `à vérifier`. Dans le rapport, `conforme` s'affiche « aucun défaut détecté ».
4. **Un juge extérieur.** Notre banc sert à développer ; le score qui compte vient de cas que nous n'avons pas écrits.

## Sondes
| Sonde | Tests RGAA 5 | Idée |
|---|---|---|
| clavier | 7.4.2, 10.5.1, 10.6.1, 12.8.1 | vraies touches, bornes de sortie, photo avec et sans focus |
| temps | 13.1.1 à 13.1.5 | 20 heures simulées en quelques secondes ; essaie vraiment le bouton « Prolonger » |
| mouvement | 13.8.1 à 13.8.3, 13.9.1 | filme la page, mesure flashs et mouvements, vérifie que « Pause » arrête l'image |
| gestes | 12.9.1, 13.14.1 | 48 touches essayées seules ; clic relâché hors de la cible |
| couleurs | 3.1.7, 3.2.1 à 3.2.4 | contraste sur les pixels affichés (dégradés, photos, ombres) |
| cohérence | 12.2.1, 12.3.2 | compare les pages d'un même site |

22 tests sur 292, dans 13 critères sur 126. Un critère touché n'est pas un critère couvert en entier.

## Mesures (29/12/2026)
| | Défauts trouvés | Fausses alertes |
|---|---|---|
| Cas W3C (ACT), **premier passage** | 19/24 | 12/71 |
| Cas W3C (ACT), après corrections | 23/24 | 3/71 |
| axe-core, mêmes cas W3C | 12/24 | 0/71 |
| Notre banc | 30/30 | 0/23 |
| axe-core, notre banc | 2/30 | 0/23 |

- Le premier passage est l'estimation la plus honnête : les corrections ont été faites en regardant ces cas. Il faudra un nouveau jeu jamais vu.
- Six règles ACT seulement, choisies parce que les sondes les visent. Ce n'est pas un classement général face à axe, qui couvre bien d'autres règles.
- Notre banc vise exprès ce qu'axe ne prétend pas vérifier.
- axe est compté « trouvé » s'il signale une violation du même critère WCAG ; ses « à vérifier » ne comptent pas.

L'essai sur deux vrais sites a révélé deux défauts invisibles sur les bancs (textes réservés aux lecteurs d'écran, défilement animé), corrigés et ajoutés à notre banc.

Écarts restants avec le W3C : redirection `<meta>` après plus de 20 h (le RGAA 13.1.2 la veut immédiate) ; contenu animé seul sur sa page (le RGAA ne prévoit pas l'exception) ; deux boutons qui se renvoient le focus (le W3C admet la sortie vers le navigateur) ; réglage de raccourci caché derrière « Open modal » (classé « à vérifier »).

## Pages derrière une connexion (30/12/2026)
Le banc `banc:session` monte un faux site avec les pièges d'un audit connecté : déconnexion par lien et par bouton, jeton gardé dans l'onglet, session prolongée par un envoi, page de connexion à la même adresse. Il vérifie que les pages privées sont vraiment auditées, qu'aucune écriture n'atteint le serveur et qu'aucun secret n'arrive dans les résultats.

Il a révélé un défaut de la sonde « temps » : ses sauts de 30 minutes ressemblaient à un ordinateur en veille, et un site qui prolonge correctement sa session était accusé à tort. Un constat tardif est maintenant confirmé minute par minute.

## Refaire les mesures
```sh
npm install
npm run banc
mkdir -p act && curl -o act/testcases.json https://www.w3.org/WAI/content-assets/wcag-act-rules/testcases.json
npm run act
```

## Suite
| Outil prévu | Critères visés | Difficulté |
|---|---|---|
| Affichage : zoom 200 %, 320 px, espacement, orientation, cibles de 24 px | 10.4, 10.11 à 10.13, 13.10 | calcul |
| Lecteur d'écran : écart entre ce qui se voit et ce qui s'entend | 7.1, 7.5, 10.2, 10.3, 10.8 | calcul + IA |
| Médias : transcription de la bande-son comparée aux sous-titres | 4.1, 4.5 à 4.8, 4.12, 4.13 | IA |
| Juge de sens : alternatives, liens, titres, étiquettes, avec preuves | 1.x, 2.2, 5.x, 6.2, 8.x, 9.x, 11.x | IA, stabilité à mesurer |
| Formulaires : fautes volontaires, erreurs, ressaisie, annulation | 11.10 à 11.16 | essai + IA |
| Outils d'édition et documents | 13.3 à 13.5, 15.x | essai + IA |
| Entretien guidé, preuve à l'appui | 14.x, 16.4, 17.1 | dépend de l'organisme |
