# Le Petit Globe · Coupe du monde IBU 2026-2027

Jeu Fantasy entre amis basé sur la Coupe du monde IBU : recrutement de 10 biathlètes (5 hommes, 5 femmes) avec un budget de 100 M, pronostics avant chaque course, points calculés automatiquement à partir des résultats réels, classements et espace administrateur.

- **Technique** : HTML, CSS et JavaScript (modules ES, sans compilation), Firebase Authentication + Realtime Database, hébergement GitHub Pages.
- **Données** : l'application n'invente **aucun** calendrier ni résultat officiel. Ils sont saisis ou importés par l'administrateur. Un espace de **démonstration** séparé contient des données entièrement fictives pour tester.

---

## 1. Essayer tout de suite (mode local, sans Firebase)

Tant que `js/config/firebase-config.js` n'est pas renseigné, l'application tourne en **mode local** : comptes et données restent dans le navigateur (badge « LOCAL »).

```bash
cd fantasy-biathlon
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

1. Créez un compte (le premier compte local devient administrateur, aucun code d'invitation n'est demandé).
2. Ouvrez **Administration › Ligue › Charger les données de démonstration**, puis basculez la ligue sur l'espace « Démonstration ».
3. Recrutez des biathlètes dans le **Mercato**, faites vos **Pronostics**, explorez les **Résultats** et le **Classement**.

> Les modules JavaScript ne fonctionnent pas en ouvrant `index.html` directement (`file://`) : utilisez un petit serveur comme ci-dessus, ou GitHub Pages.

---

## 2. Configurer Firebase

1. Allez sur <https://console.firebase.google.com> › **Ajouter un projet** (Google Analytics facultatif).
2. **Authentication** › Commencer › onglet *Sign-in method* › activez **Adresse e-mail/Mot de passe**.
3. **Realtime Database** › Créer une base de données › choisissez la région **europe-west1 (Belgique)** › démarrez en **mode verrouillé**.
4. Onglet **Règles** de la Realtime Database : remplacez le contenu par celui du fichier [`database.rules.json`](database.rules.json), puis **Publier**.
5. **Paramètres du projet** (roue dentée) › *Vos applications* › icône **Web `</>`** › enregistrez l'application (sans Firebase Hosting). Copiez l'objet `firebaseConfig` affiché.
6. Collez ces valeurs dans [`js/config/firebase-config.js`](js/config/firebase-config.js). Vérifiez que `databaseURL` est bien présent (il ressemble à `https://xxx-default-rtdb.europe-west1.firebasedatabase.app`).
7. **Authentication › Paramètres › Domaines autorisés** : ajoutez `VOTRE-PSEUDO.github.io` (le domaine GitHub Pages).

Ces clés Firebase ne sont pas secrètes : la sécurité repose sur les règles de la base.

### Devenir administrateur (une seule fois)

1. Ouvrez l'application en ligne et **créez votre compte** (onglet « Créer un compte »). Le code d'invitation sera refusé : c'est normal, aucun code n'existe encore. L'écran « Rejoindre la ligue » affiche votre **UID**.
2. Dans la console Firebase › Realtime Database › **Données**, cliquez sur `+` à la racine et créez : clé `admins`, puis à l'intérieur clé `<votre UID>` avec la valeur `true` (booléen).
3. Rechargez l'application : votre profil est créé automatiquement et l'onglet **Administration** apparaît.
4. Dans **Administration › Ligue**, définissez le **code d'invitation** et transmettez-le à vos amis. Ils créent leur compte avec ce code.

---

## 3. Publier sur GitHub Pages

1. Créez un dépôt sur GitHub (par exemple `fantasy-biathlon`), public ou privé (Pages sur dépôt privé nécessite un compte payant).
2. Déposez **tout le contenu** du dossier à la racine du dépôt (`index.html`, `css/`, `js/`, `assets/`, `manifest.webmanifest`, `.nojekyll`, `database.rules.json`, `README.md`).
   - Par le site : *Add file › Upload files* puis glissez les fichiers et dossiers.
   - Ou en ligne de commande :
     ```bash
     git init && git add . && git commit -m "Fantasy Biathlon"
     git branch -M main
     git remote add origin https://github.com/VOTRE-PSEUDO/fantasy-biathlon.git
     git push -u origin main
     ```
3. Dépôt › **Settings › Pages** › *Source* : **Deploy from a branch**, branche `main`, dossier `/ (root)` › Save.
4. Après une à deux minutes, l'application est disponible sur `https://VOTRE-PSEUDO.github.io/fantasy-biathlon/`.
5. Sur iPhone : ouvrez l'adresse dans Safari › Partager › **Sur l'écran d'accueil** pour l'utiliser comme une application.

---

## 3 bis. Mise à jour du site sur iPhone (cache)

`index.html` charge les fichiers CSS et JavaScript avec un numéro de version (`?v=…`). Après toute modification de `css/` ou `js/`, lancez `node scripts/bump-version.mjs` avant de publier : les téléphones chargeront alors la nouvelle version au lieu de leur copie en cache. Chaque fichier a sa propre empreinte : après une mise à jour, seuls les fichiers modifiés sont retéléchargés, les autres viennent de la copie gardée par le service worker (`sw.js`). Le script écrit aussi en tête de `index.html` les préchargements des modules et du SDK Firebase (bloc `preload`), pour qu'ils arrivent tous en même temps. Le script écrit aussi `version.json` : l'application ouverte le consulte au démarrage, au retour au premier plan et toutes les 5 minutes, et se recharge d'elle-même quand une nouvelle version est publiée (y compris depuis l'icône de l'écran d'accueil). Si une saisie ou une fenêtre est ouverte, un bandeau « Nouvelle version — mettre à jour » s'affiche à la place.

## 4. Saison officielle : saisir les données

Tout se fait dans **Administration**, sur l'espace **Officiel** (sélectionné par défaut).

| Étape | Où | Conseil |
|---|---|---|
| Biathlètes | Biathlètes › Ajouter ou **Import CSV** | `Prénom Nom;H;FRA;12.5;https://photo…` (genre H/F, code nation IOC, valeur en M, photo facultative) |
| Calendrier | Calendrier › Étape / Course ou **Import CSV** | `Étape 1;Lieu;SWE;2026-11-29 14:15;Sprint;F` (heure dans votre fuseau horaire). Formats : Sprint, Poursuite, Individuel, Individuel court, Mass-start, Relais, Relais mixte, Relais mixte simple |
| Résultats | Résultats › choisir la course | Saisie ligne par ligne ou **Coller un classement** : `rang;nom;temps;temps de ski;fautes;statut;position de départ`. Relais : `rang;nation;relayeur1,relayeur2,…;temps;tours de pénalité;balles de pioche` |
| Distribution | Automatique dès qu'un résultat existe ; Résultats › **Figer les points de cette course** (facultatif) | Calcule les points Fantasy, les gains de pronostics et (option) ajuste les valeurs marchandes |
| Corrections | Résultats › modifier puis **Recalculer et figer à nouveau** | Après un changement de barème : « Recalculer toutes les courses validées » |

Reprenez les informations du calendrier et des résultats publiés par l'IBU (biathlonresults.com). Les noms collés sont reconnus même dans l'ordre « NOM Prénom ».

---

## 4 bis. Synchronisation automatique des résultats (robot GitHub Actions)

Un robot (`scripts/biathlonlive-sync.mjs`, lancé par `.github/workflows/ibu-sync.yml`, qui synchronise toutes les 10 minutes et se relance de lui-même en fin de passage) lit les pages publiques de **biathlon.live**, qui publie les résultats officiels de la Coupe du monde IBU. Il récupère le calendrier des étapes et des courses, les biathlètes, et les résultats (classement, temps, fautes au tir, relais), puis écrit `data/ibu/season.json`. L'application lit ce fichier toutes les 5 minutes et **calcule les points Fantasy et les gains sans validation**. Vos saisies manuelles restent prioritaires.

- Le robot respecte le fichier robots.txt du site, attend une seconde entre deux pages et ne relit plus les résultats déjà officiels. Usage privé et non commercial uniquement, comme le prévoient les mentions légales du site.
- Biathlon.live ne publie pas les temps de ski : le bonus Fantasy « meilleur temps de ski » n'est donc pas attribué automatiquement. Vous pouvez le compléter à la main dans Administration › Résultats.
- Valeurs marchandes de départ selon le classement général de la saison précédente (22 M pour le 1er, puis −0,3 M par place, 4 M minimum), puis évolution automatique après chaque course de la saison en cours.
- Pour forcer une mise à jour : onglet **Actions › Synchronisation des résultats › Run workflow** sur GitHub. Pour arrêter le robot : désactiver le workflow (« Disable workflow »).

Si l'IBU vous accorde une clé d'accès officielle, l'ancien robot (données biathlonresults.com, avec temps de ski) peut être récupéré dans l'historique Git (`scripts/ibu-sync.mjs`, retiré le 01/12/2026).

En secours : **Administration › Résultats › Coller un classement**, puis collez le tableau copié depuis la page de résultats.

## 4 ter. Notifications push

Les joueurs activent les notifications dans **Plus › Mon profil › Notifications** (sur iPhone : app ajoutée à l'écran d'accueil, iOS 16.4 ou plus récent) et choisissent les types qu'ils veulent recevoir : prono à faire (2 h avant), stage winners et équipe incomplète (la veille de l'étape), mercato (ouverture, 3 h avant la fermeture), résultats d'une course, bilan d'étape, « quelqu'un te double », tir du jour (chaque matin ou tirs spéciaux seulement), Discussion, événements spéciaux (une semaine avant). Rien entre 22 h et 8 h, sauf le rappel de prono.

- **Envoi** : le robot `.github/workflows/push.yml` (`scripts/push/robot.mjs`) suit la ligue en temps réel et envoie via Firebase Cloud Messaging. Les règles d'envoi sont dans `scripts/push/plan.mjs` ; simulation sans envoi : `node scripts/push/test-plan.mjs`.
- **Mise en place** (une fois) : clé « Certificats Web Push » dans `vapidKey` (`js/config/firebase-config.js`) et secret GitHub `FIREBASE_SERVICE_ACCOUNT` (contenu du fichier .json du compte de service Firebase). Sans ce secret, le robot ne fait rien.
- **Données** : `push/{uid}` (jetons des appareils, préférences, demande de test), lisible par le joueur seul ; mémoire du robot dans `private/push`.
- **Arrêter** : onglet Actions › Notifications push › « Disable workflow ».

## 4 quater. Passer à la saison suivante

1. **Robot des résultats** : il suit tout seul la saison du calendrier (nouvelle saison le 1er mai, ou forcée avec la variable `BL_SEASON`, ex. `2027-28`). Au changement, il range l'ancien fichier dans `data/ibu/archive/<saison>.json`. Les prix de départ viennent du classement général final de la saison précédente.
2. **Admin › Outils › Saisons › Clôturer** (après la dernière course) : copie complète de la saison dans `archives/{espace}/{saison}` (lisible par l'administrateur seul) et un résumé (classement, titres, lanterne rouge et gage) affiché aux joueurs dans **Trophées › Palmarès des saisons**. Peut être refait si un résultat change.
3. **Admin › Outils › Saisons › Ouvrir** (avant les courses d'été de ski-roues, qui comptent pour l'hiver qui suit) : calendrier, biathlètes, résultats, équipes, pronostics, tirs du jour, réactions et actualités repartent de zéro ; réglages, barèmes, photos des stades, bots et discussion sont gardés. Chaque joueur propose un nouveau gage, refait son équipe et ses globes.

Tant que la ligue et le robot ne sont pas sur la même saison, l'application lit l'archive de la saison de la ligue (ou un calendrier vide si elle n'existe pas encore). Pensez à exporter l'espace en JSON avant d'ouvrir une saison, et à coller les règles `database.rules.json` (bloc `archives`) dans la console Firebase.

## 5. Règles du jeu (paramétrables)

- **Budget** : 100 M au départ. Budget disponible = budget initial − achats + ventes + gains de pronostics.
- **Effectif** : 5 hommes et 5 femmes. Plusieurs participants peuvent posséder le même biathlète. Achat et vente à la valeur marchande du moment.
- **Mercato** (Administration › Mercato) : *automatique* (fermé de la première course d'une étape jusqu'à X heures après la dernière, ouvert entre les étapes), *périodes personnalisées*, *toujours ouvert* ou *fermé*.
- **Points Fantasy** : un biathlète rapporte des points à chaque participant qui le possédait **au départ** de la course. Barème par défaut : points IBU du classement (90, 75, 60…), bonus de palier (victoire 20, podium 10, top 10 : 5, top 20 : 2), 0 faute +8, −2 par faute, meilleur temps de ski +8, meilleur tireur +5, performances exceptionnelles (victoire sans faute +10, meilleur skieur et tireur +10, remontée de 10 places en poursuite +10), abandon −5, puis coefficient par format (individuel et mass-start ×1,1, relais ×0,6, relais mixte simple ×0,7…). En relais, chaque relayeur reçoit les points de son équipe.
- **Mercato fermé** : pas d'achat ni de vente (ni de sélection à préparer) ; tout se fait quand le mercato rouvre.
- **Pronostics** (verrouillés au départ, y compris côté serveur) : podium uniquement (place exacte 1 M, présent mal placé 0,4 M, podium parfait +2 M), meilleur tireur 1,5 M, fautes du vainqueur 1 M, nombre de Français dans le top 10 : 1 M. En relais, les pronostics portent sur les nations.
- **Championnats du monde** : les courses d'une étape nommée « World Championships » (ou « Championnats du monde ») rapportent des points Fantasy ×1,5 et des gains de pronostics ×2 (réglables). Un onglet « Mondiaux » du classement couronne le champion du monde de la ligue. Pendant l'étape, l'application passe aux couleurs or et noir (aperçu possible dans Administration › Outils).
- **Pronostic des globes** : en rejoignant la ligue, chacun pronostique le top 10 du classement général IBU hommes et femmes, définitif pour la saison. Il est comparé au classement général final et rapporte des **points Fantasy** : place exacte 150 pts, dans le top 10 mais mal placé 40 pts, top 3 exact +300 pts, par classement (Barèmes). Simulation d'équilibrage : `node scripts/sim/simulate-season.mjs 100`.
- **Stage winners** : avant chaque étape, chacun choisit un homme et une femme de son équipe ; leurs points Fantasy sont doublés sur toutes les courses de l'étape (verrouillé au premier départ). La fenêtre « Aujourd'hui » rappelle de les choisir dans les 5 jours avant l'étape. Le gros globe se pronostique en top 10 (hommes et femmes), comparé au classement général final uniquement. Les stage winners choisis portent un badge ★ dans l'équipe et dans l'effectif visible depuis le classement.
- **Story de lancement** (js/views/story.js) : au lancement de l'app seulement (pas à chaque actualisation, de nouveau après plus d'une heure en arrière-plan), une information par page comme une story : 1. prochaine course (photo, compte à rebours, rang, points, budget, équipe) · 2. tir du jour (absente une fois le tir fait ; navigation bloquée pendant le tir) · 3. à faire : équipe incomplète, pronostic, stage winners (absente sans alerte) · 4. bilan de l'étape précédente (pendant 3 jours après la fin de l'étape) et résumé de la semaine (vu une seule fois, mémorisé sur l'appareil). Le réglage du tir reste dans le menu Plus.
- **Valeur des biathlètes en relais** : les relais ne changent pas la valeur d'un biathlète, car le résultat dépend aussi des coéquipiers.
- **Photos** : chaque onglet a sa propre photo de fond (js/config/photos.js, `tabs`). L'administrateur règle chaque photo dans Administration › Contenu › Photos des onglets : un éditeur plein écran (un doigt pour déplacer, deux doigts ou le curseur pour zoomer de 50 à 300 %), « Changer l'image » pour utiliser une photo du téléphone (réduite automatiquement et enregistrée dans `settings/photoCustom`), « Photo d'origine » pour revenir à celle du site. En dessous de 100 %, les bords se fondent dans une version floutée de la même photo.
- **Tir d'essai** : l'administrateur peut tester le tir à tout moment (Administration › Outils, ou depuis la fenêtre Aujourd'hui), sans enregistrement ni points.
- **Tir du jour** : chaque jour à partir de 5 h (heure de Paris), un mini-jeu de tir. Maintenir le bouton pour retenir sa respiration, relâcher pour tirer ; la croix doit être dans la cible noire. Retenir trop longtemps fait trembler et la fatigue augmente. Un vent du jour (calme, modéré, fort ou très fort, tiré au hasard, le même pour tous) pousse la visée et règle la difficulté. La fenêtre « Aujourd'hui » s'ouvre en plein écran. Une seule tentative par jour, la première faute arrête le tir. Chaque cible touchée rapporte 1 point Fantasy, avec un bonus de 2 points pour un 5/5, soit 7 points (réglable dans le barème, doublé les jours de tir spécial). Les tirs d'avant le 28/12/2026 gardent l'ancien barème : 5 points pour un 5/5, rien sinon.
- **Transferts** : 3 ventes au maximum par période de mercato (réglable, 0 = illimité). Les achats qui comblent une place libre sont libres. Illimité pendant l'ouverture exceptionnelle de Kontiolahti et jusqu'à Hochfilzen.
- **Marché** : seuls les biathlètes ayant couru au moins une course de la saison sont proposés ; un nouveau venu (par exemple monté de l'IBU Cup) apparaît dès sa première course.
- **Équipes des autres** : visibles en touchant un participant dans Classements.
- **Rappel** : bandeau sur l'accueil et pastille rouge sur l'onglet Pronos quand le pronostic d'une course qui part dans moins de 48 h n'est pas fait.
- **Gage du dernier** : en rejoignant la ligue, chacun choisit un gage (payer l'apéro, photo de profil choisie par le vainqueur pendant un mois, fondue ou raclette pour tout le monde), reprend la proposition d'un autre joueur ou écrit la sienne. Les propositions sont visibles de tous dans Classements. Après l'étape du Grand-Bornand, l'administrateur fixe le gage final (Administration › Ligue).
- **Mercato exceptionnel** : en mode automatique, le mercato reste ouvert pendant les étapes listées dans `MERCATO_OPEN_STAGES` (`js/core/defaults.js`), actuellement Kontiolahti.
- **Classement général** = points Fantasy + gains de pronostics × 10 (coefficient réglable).
- **Valeurs marchandes** : modifiables à la main, ou ajustées à la validation selon l'écart aux points moyens de la course (variation bornée).
- **Bond de forme** : sur un podium, la valeur visée vaut points Fantasy de la course × 0,24 M (26 M max) ; un biathlète qui vaut moins fait la moitié du chemin d'un coup. Ce bonus reste tant qu'il finit dans le top 15 et perd 25 % par course au-delà. Ex. : Hedegart, 4 M, vainqueur du sprint de Hochfilzen → 15 M.

---

## 6. Séparation démo / officiel

La base contient deux espaces totalement indépendants : `datasets/official` et `datasets/demo`. Chacun a ses biathlètes, son calendrier, ses résultats, ses équipes, ses pronostics et ses barèmes. Un bandeau et des badges « DÉMO » signalent l'espace démo, les participants fictifs n'existent que dans cet espace, et l'import d'un fichier de démo dans l'espace officiel est refusé.

---

## 7. Sécurité (règles Firebase)

- Seuls les membres de la ligue (inscrits avec le code d'invitation) lisent les données.
- Seuls les administrateurs modifient biathlètes, calendrier, résultats, barèmes, points et valeurs.
- Chaque joueur ne peut écrire que ses propres transactions, sans pouvoir les modifier après coup, et au **prix actuel** du biathlète.
- Les pronostics ne peuvent être enregistrés qu'**avant le départ** (heure du serveur) ; ceux des autres ne sont lisibles qu'une fois la course partie.

Limite assumée pour une ligue entre amis : le respect du budget, de la composition 5H/5F et des périodes de mercato est contrôlé par l'application, pas par les règles du serveur. L'administrateur peut corriger une équipe (Joueurs › Équipe).

---

## 8. Architecture

```
index.html                  Coque HTML
css/styles.css              Thème clair et sombre, responsive (mobile d'abord)
js/app.js                   Routeur, navigation, modales, écrans de connexion
js/ui.js                    Composants (avatars, badges, graphiques SVG…)
js/config/firebase-config.js Configuration Firebase
js/config/photos.js         Photos de fond des onglets
js/core/backend.js          Accès Firebase ou mode local (même interface)
js/core/store.js            État, abonnements temps réel, actions, calculs dérivés
js/core/scoring.js          Calculs purs : points, pronostics, propriété, mercato
js/core/defaults.js         Formats, barèmes et paramètres par défaut
js/core/demo-data.js        Générateur des données fictives de démonstration
js/views/*.js               Une vue par rubrique + administration
sw.js                       Service worker : notifications push, copie de secours hors connexion
scripts/                    Robots GitHub Actions (résultats, notifications), version, simulation
database.rules.json         Règles de sécurité de la Realtime Database
```

Onglets de l'administration : **Ligue** (réglages, coefficients, gage, code d'invitation, barèmes) · **Joueurs** (activité, participants, correction d'un total) · **Calendrier** (étapes, courses, mode été) · **Résultats** (état du robot, saisie, validation) · **Biathlètes** (liste, prix en série) · **Mercato** (ouverture, périodes, évolution des valeurs) · **Contenu** (actualités, photos) · **Outils** (aperçus et essais, espace de données, sauvegarde).

Ajouter une rubrique : créer `js/views/ma-vue.js` (objet avec `render`, et éventuellement `mount`, `actions`, `submits`) puis la déclarer dans `ROUTES` de `js/app.js`.

Structure de la base :

```
admins/{uid}: true
private/inviteCode
members/{uid}: { name, email, joinedAt, disabled? }
config/activeDataset: "official" | "demo"
datasets/{official|demo}/
  settings, scoring, rewards, mercatoPeriods/{id}, news/{id}
  stages/{id}, races/{id}: { stageId, format, gender, start, status }
  athletes/{id}: { name, gender, nation, price, photoUrl, active, history/{t}: prix }
  results/{raceId}: { rows: [...], bestSkiId?, bestShooterId? }
  scores/{raceId}: points calculés à la validation
  teams/{uid}/transactions/{id}: { type: buy|sell, athleteId, price, at }
  predictions/{raceId}/{uid}
```

## 9. Sauvegarde

Administration › Outils : export JSON complet d'un espace, et restauration. Pensez à exporter avant toute opération importante.

### Arrivée d'un joueur
Gage du dernier, pronostic du gros globe (top 10), puis constitution complète de l'équipe au premier mercato avant d'accéder au reste de l'application. Les achats de cette première équipe n'apparaissent pas dans l'historique des transactions.

### Classements
Résultats : chaque course indique le joueur de la ligue qui a marqué le plus de points Fantasy et le meilleur gain de pronostic ; le détail d'une course montre les points de chacun et les résultats des pronostics. Entre deux étapes, la fenêtre « Aujourd'hui » affiche le bilan de l'étape précédente.

### Mot de passe oublié
En mode local, « Mot de passe oublié ? » permet de choisir un nouveau mot de passe (les comptes sont sur l'appareil). Avec Firebase, un e-mail de réinitialisation est envoyé.

### Pronostics supplémentaires
- **Plus grosse remontée** (poursuite) : le biathlète qui gagne le plus de places entre son départ (classement du sprint de l'étape) et l'arrivée.
- **Coup de cœur** (courses individuelles) : un biathlète hors des 15 plus chers du marché ; gagné s'il finit dans le top 10.
Les positions de départ en poursuite sont déduites du sprint, ce qui active aussi le bonus Fantasy de remontée.
