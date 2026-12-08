# 🚌 WinBus DZ — Votre bus, en direct, à Tizi Ouzou

> Projet réalisé pendant le **hackathon WEBLINE** (CSI – UMMTO, 8 décembre 2026)
> Thème : **« La technologie au service de la société »** · Catégories : Mobilité, Vie quotidienne, Inclusion

## 🎯 Le projet

À Tizi Ouzou, les voyageurs attendent à l'arrêt sans savoir si le bus est déjà passé, s'il est en retard ou en panne, ni quelle ligne prendre.
**WinBus DZ** est une plateforme web gratuite et non commerciale qui permet à chaque citoyen de :

- **voir les bus en temps réel** sur une carte et les prochains passages à chaque arrêt ;
- **trouver le trajet le plus rapide** (algorithme de Dijkstra : bus, correspondances, marche, retards) ;
- **signaler** un retard, un bus bondé, une panne, un changement d'itinéraire ou un arrêt inaccessible, **à l'écrit ou à la voix** ;
- **être prévenu** (cloche + son, notification sur le téléphone, e-mail) dès qu'un problème touche ses lignes ;
- **demander à l'assistant IA**, même en darija, comment aller quelque part.

## ⭐ Ce qui le rend unique

| Innovation                                 | Détail                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Le téléphone du chauffeur = GPS du bus** | Mode chauffeur : la position est envoyée toutes les 5 s, le bus apparaît en « GPS réel ». Aucun matériel à acheter.                                                                                                                                                                                                                                                                                                                                                          |
| **Prévision des retards**                  | Modèle statistique appris ligne par ligne et heure par heure à partir des signalements (probabilité × retard moyen, pondération par la récence).                                                                                                                                                                                                                                                                                                                             |
| **Anti-faux signalements**                 | Score de confiance, vérification de position, confirmations / contestations des voisins, modération par l'admin.                                                                                                                                                                                                                                                                                                                                                             |
| **Écran d'arrêt + QR code**                | Chaque arrêt a un QR code : passages en direct sans rien installer.                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Assistant IA avec de vrais outils**      | Le modèle de langage appelle Dijkstra, les horaires et l'état des lignes : il n'invente rien.                                                                                                                                                                                                                                                                                                                                                                                |
| **Rapport intelligent**                    | Pour la Direction des transports : rapport chiffré, puis résumé rédigé par l'IA dans la langue choisie (FR / EN / AR), lu à voix haute, export PDF (avec graphique) et CSV.                                                                                                                                                                                                                                                                                                  |
| **Réservation + billet QR infalsifiable**  | Trajets locaux (21 daïras de Tizi Ouzou) et interwilayas (58 wilayas). Billet nominatif avec **QR dynamique** recalculé toutes les 30 s sur le téléphone (HMAC-SHA256, même hors connexion) : une capture d'écran expire et est refusée ; saisie manuelle possible avec contrôle d'identité obligatoire ; le chauffeur le scanne avec la caméra de son téléphone ; validation **atomique côté serveur** : un billet ne passe jamais deux fois, même avec 5 scans simultanés. |
| **« Où est mon car ? »**                   | Depuis son billet, le voyageur voit la position GPS en direct du chauffeur affecté à sa ligne.                                                                                                                                                                                                                                                                                                                                                                               |
| **Conformité loi 18-07**                   | Consentement explicite, téléchargement et suppression des données, politique de confidentialité, hébergement souverain prévu (transfert à l'étranger soumis à l'ANPDP).                                                                                                                                                                                                                                                                                                      |
| **Carte souveraine**                       | OpenStreetMap (pas de Google Maps), fond de carte configurable (`NEXT_PUBLIC_TILE_URL`) pour un serveur hébergé en Algérie.                                                                                                                                                                                                                                                                                                                                                  |

## 🚨 Exploitation et alertes

- **Car supplémentaire** : sur un départ complet, le voyageur s'inscrit en liste d'attente. Dès 6 places demandées (3 la nuit, après 19 h), l'administration reçoit une alerte (application + e-mail) et ajoute un car en un clic ; les voyageurs en attente sont prévenus.
- **Place libérée** : quand un voyageur annule, ceux qui attendent ce départ sont prévenus aussitôt (application + e-mail).
- **Arrivée à chaque arrêt** : grâce au GPS du chauffeur, chaque voyageur du car reçoit « Votre car est à … · prochain arrêt … », puis l'arrivée à destination (sans doublon).
- **Objets perdus** : déclaration depuis le billet → administration et chauffeur de la ligne prévenus ; suivi Retrouvé / Remis / Non retrouvé envoyé au voyageur (application + e-mail).
- **Panne** : le chauffeur la signale, les voyageurs concernés et l'administration sont prévenus (application, push, e-mail).
- **Trajets favoris** : un trajet réservé au moins 2 fois devient favori automatiquement, et la recherche se fait en un clic.

## 🧩 Fonctionnalités

**Public (sans compte)** : accueil animé, recherche de voyages, carte en direct des bus urbains, itinéraire, lignes et prévisions, écran d'arrêt, contact, avis, démo guidée avec voix.
**Voyageur** (accès immédiat après le code e-mail, sans validation admin) : réservation sans choisir de ligne (wilaya → commune → destination → date → places → trajets trouvés automatiquement), billet électronique avec QR code, **Mes réservations** (billets actifs + historique), annulation, « Où est mon car ? », avis et étoiles sur le trajet après le voyage, tableau de bord, signalement (formulaire + voix), assistant IA écrit et vocal, notifications (in-app, push, e-mail), profil, note de l'application.
**Chauffeur** (compte validé par l'admin, **une seule ligne affectée par l'admin**) : tableau de bord, ligne affectée, départs du jour avec places réservées, **scanner de billets** (caméra), historique des contrôles, partage GPS, car plein, signalement de panne (voyageurs concernés prévenus).
**Administrateur** (adresse secrète + double authentification) : statistiques de transport (réservations, billets validés / non utilisés, recettes), géographie (wilayas, daïras, communes), trajets locaux et interwilayas (prix, places, horaires), affectation / changement de ligne des chauffeurs, validation / refus / suspension des comptes, réservations et billets, modération des signalements et des avis, édition des lignes urbaines, QR codes d'arrêts, annonces, messages, rapport intelligent PDF/CSV, régénération des données de démo.
**Partout** : français, anglais, arabe (de droite à gauche), mode clair / sombre, application installable (PWA) et page hors ligne, responsive.

## 🛠️ Technologies

- **Next.js 16** (App Router, React 19, TypeScript) — interface et API dans un seul projet déployé sur **Vercel**
- **Tailwind CSS 4**, **Motion** (animations), **Lucide** (icônes)
- **Leaflet / React-Leaflet** + OpenStreetMap (CARTO) — carte
- **Drizzle ORM** + **libSQL / Turso** — base de données
- **Vercel AI SDK** (fournisseur compatible OpenAI, ex. Groq) — assistant à outils, compréhension de la voix, rapport
- **Web Speech API** — reconnaissance vocale et lecture à voix haute
- **jose** (sessions JWT httpOnly), **bcryptjs**, **zod**, **nodemailer** (SMTP), **web-push** (notifications)
- **next-intl** (FR / EN / AR), **next-themes**, **Recharts**, **jsPDF** + autotable, **PapaParse**, **qrcode**

### Algorithmes

- **Dijkstra** (`src/lib/network.ts`) : graphe dont les nœuds sont (arrêt, ligne, sens) ; arêtes pondérées par le temps de trajet, l'attente moyenne (demi-fréquence + retard en cours), la correspondance et la marche (< 900 m).
- **Simulation des bus** : position calculée à partir des horaires (départs, vitesse, arrêts de 30 s) → tous les écrans voient les mêmes bus.
- **Projection GPS** : la position du chauffeur est projetée sur le tracé pour estimer l'arrivée aux arrêts suivants.
- **Modèle de retards** (`src/lib/delays.ts`) : pondération des signalements (confiance, GPS, chauffeur, votes), demi-vie de 7 jours, lissage horaire.

## 🚀 Lancer le projet en local

Prérequis : Node.js 20 ou plus.

```powershell
git clone https://github.com/akliDEV16/winbus-dz-final.git
cd winbus-dz-final
npm install
npm run dev
```

Ouvrez **http://localhost:3000**.

Sans configuration de production, le projet peut fonctionner en **mode démo local** : base SQLite locale `data/winbus.db`, codes e-mail de démonstration affichés à l'écran et assistant sans IA générative. Le comportement exact dépend des variables d'environnement et de la configuration du projet.

Comptes de démonstration :

- Voyageur : `demo@winbus.dz` — mot de passe : `Demo2026!`
- Chauffeur : `chauffeur@winbus.dz` — mot de passe : `Demo2026!`

Le compte chauffeur doit être accepté et une ligne doit lui être affectée par l'administration avant de pouvoir tester toutes les fonctions liées à une ligne.

L'administration est accessible uniquement par le chemin défini dans `ADMIN_PATH`. En local, le tableau des comptes de démonstration plus bas indique les identifiants de démonstration documentés dans ce README.

## 🧪 Guide de test pour les jurés

### Version en ligne

- Dépôt GitHub : https://github.com/akliDEV16/winbus-dz-final
- Site de démonstration communiqué pour le projet : https://winbus-dz-final.vercel.app

Si Vercel affiche un autre domaine dans **Project → Domains**, utilisez le domaine de production affiché dans Vercel. La disponibilité du site et des comptes dépend du déploiement et de la base de données de production.

### Tester l'espace Voyageur

1. Ouvrir le site.
2. Accéder à l'inscription ou à la connexion Voyageur.
3. Utiliser le compte de démonstration ci-dessous si celui-ci existe dans la base de données utilisée :
   - E-mail : `demo@winbus.dz`
   - Mot de passe : `Demo2026!`
4. Tester la recherche d'un trajet, les réservations, les billets QR, les signalements, les avis, les notifications et l'assistant.

### Tester l'espace Chauffeur

1. Ouvrir la connexion Chauffeur.
2. Utiliser le compte de démonstration si celui-ci a été créé dans la base active :
   - E-mail : `chauffeur@winbus.dz`
   - Mot de passe : `Demo2026!`
3. Le compte chauffeur doit être validé par un administrateur et avoir une ligne affectée.
4. Tester les départs, le scanner QR, l'historique des contrôles, le partage GPS et le signalement d'une panne. Autoriser l'accès à la caméra et à la géolocalisation du navigateur si demandé.

### Tester l'espace Administrateur

- E-mail administrateur communiqué pour le projet : `aklimansouri258@gmail.com`
- Chemin d'accès de production communiqué : `/gestion-winbus-2026-x92k`
- Adresse complète (si le domaine Vercel est bien celui indiqué plus haut) : `https://winbus-dz-final.vercel.app/gestion-winbus-2026-x92k`
- Mot de passe : utiliser la valeur réellement définie dans la variable `ADMIN_PASSWORD` de l'environnement concerné.
- Code de double authentification : utiliser le code reçu par le canal configuré (par exemple e-mail).

**Important :** le mot de passe administrateur de production n'est volontairement pas publié dans ce README. Le propriétaire du projet doit le communiquer directement aux jurés ou créer un compte temporaire dédié. Le chemin `ADMIN_PATH` n'est pas un mot de passe et ne remplace pas l'authentification.

Dans l'administration, les jurés peuvent notamment tester les statistiques, la gestion des trajets, les comptes chauffeurs, les réservations, les billets, les signalements, les avis, les annonces et les rapports.

### Vérification avant la démonstration

- Vérifier que le site de production s'ouvre.
- Vérifier que les variables d'environnement Vercel sont renseignées.
- Vérifier que `DATABASE_URL` et `DATABASE_AUTH_TOKEN` pointent vers la base Turso attendue.
- Vérifier que les deux comptes de démonstration existent bien dans cette base.
- Vérifier que le chauffeur est validé et qu'une ligne lui est affectée.
- Vérifier que l'adresse e-mail de l'administrateur reçoit le code 2FA.
- Après toute modification des variables Vercel, redéployer l'application.

## ☁️ Déploiement (Vercel)

1. Créez une base **Turso** : `turso db create winbus`, puis récupérez l'URL (`turso db show winbus --url`) et un jeton (`turso db tokens create winbus`).
2. Dans Vercel → _Settings → Environment Variables_, renseignez les variables réellement requises et listées dans **`.env.example`** (session, admin, Turso, SMTP, IA, VAPID).
3. Vérifiez que `DATABASE_URL` et `DATABASE_AUTH_TOKEN` contiennent les vraies valeurs Turso, jamais des exemples ou des espaces réservés.
4. Déployez avec `npx vercel --prod` ou déclenchez un nouveau déploiement depuis Vercel après un `git push`.

## 🔒 Sécurité et vie privée

Mots de passe chiffrés (bcrypt) · sessions JWT en cookie httpOnly · codes à 6 chiffres hachés (10 min, 5 essais, renvoi après 60 s) · limitation des requêtes · administration invisible (adresse secrète, 404 sinon) + double authentification · droits vérifiés côté serveur sur chaque API · position des voyageurs jamais enregistrée · seul le prénom apparaît publiquement.

## 🌱 Modèle B2G et impact

**Gratuit pour les citoyens**, sans publicité ni revente de données. **Licence annuelle B2G** pour la wilaya, la direction des transports et les opérateurs : tableau de bord temps réel, rapports intelligents, capteurs en gare, annonces et données.
Feuille de route : pilote à Tizi Ouzou (chauffeurs volontaires, capteur à la gare de Bouhinoun, ligne universitaire) → convention B2G, hébergement en Algérie, déclaration à l'ANPDP → fourgons privés, autres wilayas, données ouvertes.

## 🗄️ Base de données

Tables : `users` (voyageurs, chauffeurs, admins via `role`), `wilayas`, `dairas`, `communes`, `stops`, `routes`, `trips`, `driver_assignments`, `reservations`, `tickets`, `qr_validations`, `route_reviews`, `reviews`, `reports`, … (schéma Drizzle : `src/lib/db/schema.ts`).
**Migrations** : automatiques au premier démarrage (`src/lib/db/index.ts`, `CREATE TABLE IF NOT EXISTS` + index), données géographiques et trajets insérés par `src/lib/db/seed-geo.ts`.

Contraintes garanties côté serveur :

- un chauffeur = une seule affectation active (index unique partiel `driver_one_active_idx`) ;
- une réservation = un trajet ; un billet = un code unique ; places limitées par une insertion conditionnelle ;
- un QR code ne sert qu'une fois : `UPDATE tickets SET status='used' … WHERE status='valid' AND <ligne du chauffeur> AND <réservation non annulée> RETURNING id` ;
- un chauffeur ne valide que les billets de sa ligne ; un billet annulé ou falsifié est refusé.

## ✅ Tests

`python3 tests/e2e_session.py` (4 vérifications) : réservation impossible sans compte, et un ancien cookie de connexion est refusé si la base est recréée (session liée à l'empreinte du compte).

`python3 tests/e2e_mail_scan.py` (18 vérifications, serveur lancé avec `SMTP_HOST=127.0.0.1 SMTP_PORT=2525 SMTP_USER=test SMTP_PASS=test DEMO_SHOW_CODE=false`) : e-mails réellement reçus (code d'inscription, code admin, panne, place libérée) et scan dans un vrai navigateur du QR dynamique affiché sur le billet.

Serveur lancé (`npm run build && npm start`), puis `python3 tests/e2e_api.py` (48 vérifications) et `python3 tests/e2e_ops.py` (40 vérifications : liste d'attente, car supplémentaire, place libérée, objets perdus, arrivée aux arrêts, favoris). Les 44 premières couvrent : (inscription voyageur sans validation, chauffeur en attente puis accepté, affectation unique, recherche locale et interwilaya, réservation, QR, scan valide, billet déjà utilisé, QR falsifié, mauvaise ligne, billet annulé, 5 scans simultanés → 1 seul validé, restrictions de rôles, administration).

## 🔑 Comptes de démonstration

| Espace                                                      | Identifiant                 | Mot de passe / accès                 | Conditions                                                                                                                                 |
| ----------------------------------------------------------- | --------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Voyageur                                                    | `demo@winbus.dz`            | `Demo2026!`                          | Le compte doit exister dans la base active.                                                                                                |
| Chauffeur                                                   | `chauffeur@winbus.dz`       | `Demo2026!`                          | Le compte doit exister, être validé par l'admin et avoir une ligne affectée.                                                               |
| Administrateur local (valeurs de démonstration documentées) | `admin@winbus.dz`           | `WinBus-Admin-2026!`                 | Chemin local indiqué dans la configuration : `/gestion-qx7`. À utiliser uniquement si ces valeurs sont effectivement configurées en local. |
| Administrateur de production                                | `aklimansouri258@gmail.com` | Valeur privée de `WinBus@Admin2026!` | Chemin communiqué : `/gestion-winbus-2026-x92k` ; code 2FA requis.                                                                         |

**Attention aux comptes de démonstration :** la présence de ces identifiants dans le README ne crée pas automatiquement les comptes dans la base Turso. Avant la présentation, le propriétaire doit vérifier que les comptes Voyageur et Chauffeur ont bien été initialisés dans la base de production. Les paramètres locaux et ceux de Vercel peuvent être différents.

## 🔐 Variables d'environnement et secrets

- Consulter `.env.example` pour connaître les noms des variables attendues par le projet.
- Ne jamais publier le fichier `.env`, `DATABASE_AUTH_TOKEN`, `SESSION_SECRET`, `ADMIN_PASSWORD`, une clé API IA, un mot de passe SMTP ou une clé VAPID privée.
- Sur Vercel, ajouter les variables dans **Project → Settings → Environment Variables**, puis redéployer.
- Pour les tests du jury, privilégier des comptes de démonstration ou un compte administrateur temporaire. Révoquer ou modifier les accès temporaires après la présentation.

---

Projet réalisé dans le cadre du hackathon **WEBLINE – CSI, UMMTO**, le 8 décembre 2026.
