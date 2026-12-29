# a11y-lab

**Un audit d'accessibilité qui essaie vraiment la page.** Il appuie sur les touches, clique, attend 20 heures simulées, filme les animations et mesure les couleurs affichées. À la fin : un rapport lisible, avec une preuve pour chaque défaut et une piste pour le corriger.

Référentiels : [RGAA 5](https://rgaa5.accessibilite.numerique.gouv.fr/) (version bêta) et WCAG 2.2. Projet en développement.

![Début d'un rapport : 10 défauts à corriger, 0 à vérifier, 5 tests sans défaut détecté, puis le détail d'un contraste insuffisant](docs/rapport.png)

## Démarrer

Il faut [Node.js](https://nodejs.org) 20 ou plus, et git. Puis, dans un terminal :

```sh
npx --allow-git=root github:Evbrs/a11y-lab monsite.fr
```

C'est tout. (`--allow-git=root` autorise npm à prendre l'outil directement sur GitHub : les versions récentes le refusent sinon.) Au premier lancement, l'outil télécharge son navigateur. Il trouve ensuite 5 pages du site, les audite et ouvre le rapport.

Pas de site sous la main ? Essaie la démo, un petit site piégé :

```sh
npx --allow-git=root github:Evbrs/a11y-lab --demo
```

> **Attention :** l'outil clique et tape dans les pages. Lance-le sur ton site, ou avec l'accord de son propriétaire. Par défaut, il bloque les envois de données au serveur (tout sauf GET, HEAD, OPTIONS et les lectures GraphQL). Les WebSockets et les liens qui agissent en GET ne sont pas bloqués.

## Ce qu'il vérifie

| | Exemples de défauts trouvés |
|---|---|
| **Clavier** | on reste coincé dans un champ ; on ne voit pas où on est ; un bandeau cache l'élément actif |
| **Temps** | la session expire sans prévenir ; le bouton « Prolonger » ne prolonge rien |
| **Mouvement** | flashs dangereux ; animation sans fin ; bouton « Pause » sans effet |
| **Gestes** | une lettre tapée déclenche une action ; un clic ne peut pas être annulé |
| **Couleurs** | texte illisible sur une photo ou un dégradé ; lien reconnaissable à sa seule couleur |
| **Cohérence** | le menu ou l'aide change de place d'une page à l'autre |
| **Code** | images sans alternative, champs sans étiquette… grâce à [axe-core](https://github.com/dequelabs/axe-core) |

**Ce qu'il ne fait pas :** nos essais couvrent 22 des 292 tests du RGAA 5. Le rapport liste les critères qu'il reste à contrôler à la main. Un rapport sans défaut n'est donc pas une preuve de conformité.

## Pages derrière une connexion

```sh
npx --allow-git=root github:Evbrs/a11y-lab monsite.fr/compte --connexion
```

Une fenêtre s'ouvre. Connecte-toi comme d'habitude, double authentification comprise, puis va sur la page à auditer. Appuie sur Entrée dans le terminal, ou ferme la fenêtre : l'audit reprend ta session. L'outil ne te demande jamais ton mot de passe, et la session est oubliée à la fin.

- **Utilise un compte de test.** Les essais cliquent dans la page, et le rapport peut citer ce qu'elle affiche.
- **Déconnexion :** les liens et boutons « Se déconnecter » reconnus sont évités. Si la session se ferme quand même, l'outil le détecte et le dit, au lieu d'auditer la page de connexion.
- **Session prolongée par le serveur :** si l'outil signale une limite de temps à vérifier, autorise l'adresse qui prolonge la session, par exemple `--autoriser /auth/refresh`.
- **Pour éviter de se reconnecter à chaque fois :** `--connexion --session session.json` garde la session, puis `--session session.json` la réutilise tant qu'elle est valable. Ce fichier donne accès au compte : ne le partage pas et ne le mets pas dans git.
- **Préproduction protégée par un mot de passe du navigateur :** `https://nom:motdepasse@preprod.monsite.fr`. Le mot de passe n'apparaît pas dans le rapport, mais il reste dans l'historique de ton terminal.

Certains services, comme Google, peuvent refuser la connexion depuis une fenêtre pilotée. Passe alors par un compte avec identifiant et mot de passe.

## Options

```sh
npx --allow-git=root github:Evbrs/a11y-lab monsite.fr --pages 10              # plus de pages
npx --allow-git=root github:Evbrs/a11y-lab monsite.fr monsite.fr/contact      # exactement ces pages
npx --allow-git=root github:Evbrs/a11y-lab localhost:3000                     # site en développement
```

| Option | Effet |
|---|---|
| `--pages <n>` | nombre de pages à trouver, 5 par défaut |
| `--sortie <dossier>` | où écrire les rapports, `rapports-a11y` par défaut |
| `--ci` | code de sortie 1 s'il y a un défaut, et le rapport ne s'ouvre pas |
| `--connexion` | ouvre une fenêtre pour te connecter avant l'audit |
| `--session <fichier>` | garde ou réutilise une session |
| `--autoriser <texte>` | permet les envois vers les adresses qui contiennent ce texte |
| `--autoriser-envois` | laisse la page écrire sur le serveur : site de test seulement |

Chaque audit donne trois fichiers : `.html` à lire, `.md` à coller dans un ticket, `.json` pour tes scripts (tous les constats).

### Dans GitHub Actions

```yaml
- run: npx --yes playwright install-deps chromium
- run: npx --yes --allow-git=root github:Evbrs/a11y-lab https://monsite.fr --ci
```

### Avec Claude Code

Le [skill `audit-rgaa`](.claude/skills/audit-rgaa/SKILL.md) lance l'outil, contrôle chaque défaut dans le navigateur, puis examine les critères restants. Pour l'installer :

```sh
git clone https://github.com/Evbrs/a11y-lab
mkdir -p ~/.claude/skills && cp -R a11y-lab/.claude/skills/audit-rgaa ~/.claude/skills/
```

Ensuite, demande simplement : « audite l'accessibilité de monsite.fr ».

## Est-ce fiable ?

Mesuré sur 95 cas de test officiels du W3C, pour les six règles visées par nos essais :

| | Défauts trouvés | Fausses alertes |
|---|---|---|
| Nos essais, premier passage | 19 sur 24 | 12 sur 71 |
| Nos essais, après corrections | 23 sur 24 | 3 sur 71 |
| axe-core seul | 12 sur 24 | 0 sur 71 |

Le premier passage est le chiffre le plus honnête, car les corrections ont été faites en regardant ces cas. Et ce n'est pas un classement : axe couvre beaucoup d'autres règles. [Méthode, limites et suite prévue](docs/recherche.md).

## Contribuer

```sh
git clone https://github.com/Evbrs/a11y-lab && cd a11y-lab
npm install
npm run demo     # auditer le site piégé
npm run banc     # 53 cas de contrôle, environ 30 secondes
npm run banc:session   # faux site à connexion
```

Une fausse alerte ou un défaut manqué ? [Ouvre un ticket](https://github.com/Evbrs/a11y-lab/issues) avec le bout de page concerné. Chaque cas corrigé rejoint le banc de contrôle (`src/banc/cas.ts`).

## Vie privée et licence

L'audit se fait sur ton ordinateur : pas de compte, pas de mesure d'audience, aucun résultat envoyé. L'outil contacte seulement le site audité, GitHub (l'outil et la liste officielle des critères), npm et le serveur de téléchargement de Playwright.

Code sous licence [MIT](LICENSE).
