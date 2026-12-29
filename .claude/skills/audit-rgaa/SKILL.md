---
name: audit-rgaa
description: Audite l'accessibilité d'un site selon le RGAA 5 avec les sondes d'a11y-lab, axe et un navigateur piloté. À utiliser pour un audit d'accessibilité, RGAA ou WCAG, ou pour vérifier une correction.
---
# Audit RGAA

1. **Cadrer.** Pages à auditer (accueil, contact, plan du site, un formulaire, un contenu type). Vérifier l'accord du propriétaire : les sondes cliquent et tapent. Jamais dans une session connectée à de vraies données.
2. **Sondes.** `npm run audit -- <pages>` dans a11y-lab. Lire `rapports/<site>.md`, y compris « Non examiné ».
3. **axe** sur les mêmes pages, pour le balisage. Ses `incomplete` sont des questions, pas des réussites.
4. **Contrôler chaque échec** dans le navigateur (Chrome DevTools) avant de l'écrire. Un constat non reproduit est retiré, et noté comme fausse alerte.
5. **Le reste.** Parcourir les critères non couverts. Pour chacun : ce qui a été fait, ce qui a été vu, verdict. Sans preuve, écrire « non examiné ».
6. **Rapport.** Par critère : verdict, page, élément, preuve, correction. Donner le nombre de tests réellement examinés sur 292.

Ne jamais écrire « conforme au RGAA » : les sondes ne couvrent qu'une partie des tests, et une déclaration engage l'organisme.
