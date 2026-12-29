# Plan fonctionnel et technique final

## 1. Présentation

**Les Routes Oubliées** est une application web immersive destinée à accompagner les aventures de la **Compagnie des Routes Oubliées**.

L’application publique permet aux aventuriers de :

* consulter le message important de l’étape actuelle ;
* voir un compte à rebours éventuel ;
* découvrir la présentation de la Compagnie ;
* consulter les cartes des aventuriers ;
* observer la progression de la carte ;
* lire le carnet des quêtes révélées.

Une interface d’administration permet de préparer et publier les contenus sans modifier le code ni redéployer l’application.

## 2. Objectifs

Le projet doit fournir :

* une expérience visuelle inspirée d’un univers médiéval-fantastique ;
* une navigation simple sur ordinateur et mobile ;
* une gestion progressive des révélations ;
* une séparation stricte entre brouillons et contenus publics ;
* une administration sécurisée par Cloudflare Access ;
* une interface accessible ;
* une architecture simple à maintenir ;
* un déploiement léger dans un conteneur Proxmox LXC.

## 3. Utilisateurs

### 3.1 Visiteur ou aventurier

Peut :

* consulter les pages de contenu ;
* voir uniquement les contenus publiés et révélés ;
* naviguer sans compte applicatif : aucune inscription ni mot de passe n’existe, l’accès au site est ouvert par Cloudflare Access qui protège la totalité de l’hôte ;
* consulter le site sur ordinateur, tablette ou téléphone.

Ne peut pas :

* accéder aux brouillons ;
* modifier un contenu ;
* choisir la carte active ;
* révéler une quête ;
* accéder aux fonctions d’administration.

### 3.2 Administrateur autorisé

Deux niveaux existent : l’administrateur général accède à tout, l’administrateur limité uniquement aux onglets qui lui sont ouverts (voir l’addendum du 2026-12-29).

Un administrateur général peut :

* se connecter avec Cloudflare Access ;
* accéder à l’administration si son email est autorisé ;
* gérer les contenus ;
* publier ou masquer les quêtes ;
* sélectionner le message actif ;
* sélectionner la carte active ;
* administrer les aventuriers ;
* gérer les médias ;
* consulter le journal d’audit ;
* gérer les emails administrateurs autorisés.

## 4. Périmètre du MVP

Le MVP comprend :

* le socle Angular ;
* le socle Spring Boot ;
* PostgreSQL ;
* Flyway ;
* l’authentification Cloudflare Access protégeant la totalité de l’hôte, Radar et administration inclus ;
* l’allowlist d’administrateurs ;
* la page d’accueil ;
* la page carte ;
* le carnet des quêtes ;
* l’administration ;
* la gestion des médias hors cartes ;
* l'import de points d'attention IGN dans le Radar depuis un fichier `.carte` ;
* la prévisualisation ;
* l'installation PWA des pages de contenu ;
* la consultation hors ligne du dernier contenu public synchronise ;
* le responsive ;
* les exigences d’accessibilité ;
* le journal d’audit léger ;
* la documentation de déploiement et de sauvegarde.

Le MVP n’inclut pas :

* le chat Arkhavel ;
* Telegram ;
* le temps réel ;
* les notifications push ;
* la modification admin hors ligne ;
* le versioning complet des contenus ;
* le rollback éditorial ;
* une gestion complexe des rôles ;
* une application mobile native.

## 5. Navigation publique

### 5.1 Header

Le header contient :

* le logo de la Compagnie ;
* le nom du site ;
* éventuellement un sous-titre ;
* un lien vers l’accueil sur le logo et le titre.

### 5.2 Navigation desktop

Sur écran large :

* menu latéral ;
* icône et libellé pour chaque entrée ;
* indication claire de la page active.

Entrées :

1. Accueil ;
2. Carte ;
3. Bloc-notes.

### 5.3 Navigation mobile

Sur mobile :

* barre de navigation inférieure ;
* trois entrées maximum ;
* icône et libellé ;
* zone tactile suffisamment grande ;
* aucun recouvrement du contenu.

Entrées :

1. Accueil ;
2. Carte ;
3. Notes.

### 5.4 PWA publique

L'application publique est installable comme PWA lorsque le navigateur le permet.

Regles :

* le service worker sert le shell public et les assets versionnes ;
* les contenus publics sont sauvegardes dans un snapshot local pour consultation hors ligne ;
* la mise a jour compare une empreinte publique avant de remplacer le snapshot ;
* l'administration reste une experience en ligne ;
* aucune notification push n'est prevue dans le MVP.

## 6. Page d’accueil

La page d’accueil est une page verticale composée de trois sections principales.

### 6.1 Parchemin de l’étape actuelle

Le parchemin présente le message actuellement sélectionné.

Champs d’un message :

* identifiant ;
* titre ;
* contenu Markdown ;
* niveau d’importance ;
* statut éditorial ;
* indicateur actif ;
* activation du compte à rebours ;
* date et heure de fin ;
* message à afficher après expiration ;
* dates de création et de modification ;
* auteur de la dernière modification.

Niveaux d’importance proposés :

* information ;
* avertissement ;
* quête imminente ;
* réussite ;
* mystère.

Règles :

* un seul message actif à la fois ;
* seul un message publié peut être actif ;
* un brouillon ne peut jamais être exposé par l’API publique ;
* un message archivé ne peut pas être actif ;
* la date de fin est enregistrée en UTC ;
* le fuseau d’affichage par défaut est `Europe/Paris`;
* la date exacte de fin reste consultable même lorsqu’un compte à rebours est affiché ;
* après expiration, afficher le message prévu ou un état terminé neutre ;
* le compte à rebours ne doit pas provoquer d’annonces vocales chaque seconde.

### 6.2 Présentation de la Compagnie

La section présente :

* le nom de la Compagnie ;
* son icône ou logo ;
* une description courte ;
* une description longue ;
* le texte alternatif de l’image.

Le cadre peut être décoratif, mais le texte doit rester lisible sans l’image de fond.

### 6.3 Aventuriers

Chaque aventurier dispose d’une carte contenant :

* nom ;
* titre, classe ou fonction ;
* avatar ;
* description courte ;
* forces ;
* faiblesses ;
* texte alternatif ;
* visibilité ;
* ordre d’affichage.

Règles :

* seules les cartes visibles apparaissent publiquement ;
* l’ordre est administrable ;
* les forces et faiblesses doivent être lisibles sans dépendre uniquement d’icônes ;
* une carte masquée reste modifiable dans l’administration.

## 7. Page Carte

### 7.1 Objectif

La page Carte révèle progressivement la destination recherchée.

### 7.2 Ressources

Les images de carte initiales peuvent être versionnées dans le dépôt public, dans un répertoire dédié tel que :

```text
frontend/public/assets/maps/
```

Les cartes versionnées peuvent donc être consultées dans l’historique du dépôt. Ce risque de divulgation est accepté pour ces assets.

Les nouveaux fonds de carte administrables peuvent aussi provenir de la médiathèque, via une URL interne `/media/{id}`.

La base de données conserve :

* le nom de la vision ;
* sa description ;
* son chemin d’asset versionné ou son URL média interne ;
* son texte alternatif ;
* son ordre ;
* son statut ;
* son état actif.

### 7.3 Étapes initiales

Prévoir au minimum :

1. carte entièrement dissimulée ;
2. carte révélant la première quête ;
3. carte après la deuxième quête ;
4. carte après la troisième quête ;
5. carte après la quatrième quête ;
6. carte finale révélant le Val d’Aurelune.

Les titres affichés peuvent être modifiés depuis l’administration.

### 7.4 Règles

* une seule carte active publiquement ;
* seule une carte publiée peut être active ;
* une carte brouillon reste visible uniquement en prévisualisation admin ;
* l’image doit s’adapter aux petits écrans ;
* un zoom ne doit pas être indispensable pour accéder à l’information principale ;
* une description textuelle doit expliquer les informations essentielles portées par la carte.

## 8. Bloc-notes des quêtes

### 8.1 Structure

Cinq entrées fixes existent dans l’administration :

1. Quête 1 ;
2. Quête 2 ;
3. Quête 3 ;
4. Quête 4 ;
5. Val d’Aurelune.

Chaque entrée possède un code technique stable :

```text
QUEST_1
QUEST_2
QUEST_3
QUEST_4
VAL_D_AURELUNE
```

Le titre public peut être personnalisé sans modifier le code technique.

### 8.2 Contenu d’une quête

Chaque quête comprend :

* titre ;
* résumé ;
* événements importants ;
* indices découverts ;
* épreuves réalisées ;
* contenu complémentaire ;
* médias éventuels ;
* statut éditorial ;
* visibilité publique ;
* ordre ;
* dates de création et de modification.

Les champs narratifs sont écrits en Markdown.

### 8.3 États

Statut éditorial :

* `DRAFT`;
* `PUBLISHED`;
* `ARCHIVED`.

Visibilité :

* `visibleToPlayers = true`;
* `visibleToPlayers = false`.

Une quête est visible publiquement uniquement si :

```text
publicationStatus = PUBLISHED
ET
visibleToPlayers = true
```

### 8.4 Règles

* les cinq quêtes sont toujours visibles dans l’administration ;
* les quêtes masquées n’apparaissent pas dans la navigation publique ;
* une quête en brouillon ne doit jamais être rendue publique ;
* la case « Afficher aux aventuriers » ne suffit pas si le contenu est encore en brouillon ;
* une quête archivée ne doit plus être affichée ;
* si aucune quête n’est visible, afficher un état d’attente narratif ;
* l’administration doit clairement distinguer brouillon, publié, visible et archivé.

Message vide initial suggéré :

> Les pages du carnet demeurent encore scellées. Elles se dévoileront lorsque la Compagnie aura franchi ses premières épreuves.

## 9. Édition Markdown

### 9.1 Fonctionnalités

L’éditeur permet une saisie Markdown enrichie :

* paragraphes ;
* titres ;
* gras ;
* italique ;
* listes ;
* citations ;
* liens ;
* images issues de la médiathèque ;
* titre visible et taille contrôlée pour les images du carnet ;
* prévisualisation.

### 9.2 Sécurité

Le système doit :

* stocker le Markdown source ;
* refuser le HTML brut ;
* produire un HTML nettoyé ;
* refuser les scripts ;
* refuser les gestionnaires d’événements inline ;
* refuser les protocoles d’URL dangereux ;
* limiter les tailles d’images Markdown aux valeurs prévues par l’application ;
* empêcher toute exécution de code ;
* tester des charges XSS connues.

## 10. Administration

### 10.1 Accès par easter egg

L’easter egg :

* est présent dans l’interface publique ;
* déclenche l’ouverture de la connexion admin ;
* peut rediriger vers `/admin`;
* ne constitue pas une protection ;
* ne doit jamais accorder de session ou de privilège directement.

L’accès direct à `/admin` existe. L’absence de lien visible n’est pas une mesure de sécurité.

Le geste exact de l’easter egg sera choisi lors du lot 9. Cette décision n’est pas bloquante.

### 10.2 Authentification Cloudflare Access

Flux attendu :

1. l’utilisateur ouvre une URL du site ;
2. Cloudflare Access intercepte la requête avant l’origine, aucun écran de connexion applicatif n’existe ;
3. Cloudflare Access authentifie l’utilisateur et injecte son assertion sur chaque requête proxifiée ;
4. le backend valide le JWT Cloudflare : signature, `iss`, `aud` et horodatages ;
5. le backend normalise l’adresse email portée par le jeton ;
6. le backend vérifie l’allowlist administrateur pour les routes `/api/admin/**` ;
7. aucune session applicative n’est créée : chaque requête est validée indépendamment ;
8. la déconnexion passe par `/cdn-cgi/access/logout` ;
9. sinon, l’accès est refusé.

Message de refus :

> Accès réservé aux éclaireurs autorisés.

Ne pas révéler :

* la liste des emails autorisés ;
* la raison technique détaillée ;
* les identifiants internes ;
* les claims reçus.

### 10.3 Allowlist des administrateurs

Table prévue :

```text
admin_allowed_emails
- id
- email
- label
- active
- general_admin
- created_at
- updated_at
```

Variable d’amorçage :

```text
ADMIN_BOOTSTRAP_EMAILS
```

Règle d’amorçage :

* si la table ne contient encore aucun administrateur, importer les emails de la variable ;
* une fois la table initialisée, elle devient la source de vérité ;
* ne pas réinsérer automatiquement à chaque démarrage un email supprimé ;
* empêcher la désactivation, la suppression ou la rétrogradation du dernier administrateur général actif ;
* normaliser les emails en minuscules ;
* ne jamais exposer la liste dans l’API publique.

### 10.4 Tableau de bord

Afficher au minimum :

* le message parchemin actif ;
* la carte active ;
* les quêtes visibles ;
* le nombre d’aventuriers visibles ;
* les dernières actions d’audit ;
* un accès à la prévisualisation.

### 10.5 Modules

L’administration comprend :

* Accueil et parchemins ;
* Compagnie ;
* Aventuriers ;
* Carte ;
* Bloc-notes ;
* Médias ;
* Administrateurs ;
* Journal d’audit ;
* Paramètres ;
* Compta.

## 11. Gestion des médias

### 11.1 Périmètre

Sont administrables :

* logo de la Compagnie ;
* avatars ;
* illustrations des quêtes ;
* autres images narratives.

Les cartes géographiques initiales sont gérées comme assets versionnés dans le dépôt. Les nouveaux fonds administrables peuvent aussi être ajoutés depuis la médiathèque.

### 11.2 Stockage

* fichier dans un volume persistant ;
* métadonnées en base ;
* pas de fichier binaire volumineux dans PostgreSQL.

Métadonnées :

```text
media_assets
- id
- original_filename
- stored_filename
- relative_path
- mime_type
- size_bytes
- width
- height
- alt_text
- created_at
- created_by
```

### 11.3 Contraintes

Formats MVP :

* PNG ;
* JPEG ;
* WebP.

Règles :

* taille maximale configurable ;
* nom serveur généré ;
* validation côté backend ;
* pas de SVG dans le MVP ;
* pas de chemin fourni directement par le client ;
* suppression interdite lorsqu’un média est utilisé, sauf remplacement explicite ;
* texte alternatif obligatoire pour un média informatif.

## 12. Prévisualisation

Un administrateur doit pouvoir prévisualiser :

* un message non actif ;
* une carte non active ;
* une quête masquée ou en brouillon ;
* une carte d’aventurier masquée.

La prévisualisation :

* exige une session admin ;
* ne rend pas le contenu accessible par l’API publique ;
* doit être clairement identifiée comme prévisualisation ;
* ne doit pas modifier automatiquement le statut de publication.

## 13. Journal d’audit léger

Le MVP ne comporte pas de versioning complet.

Table :

```text
audit_logs
- id
- actor_email
- action
- entity_type
- entity_id
- summary
- created_at
```

Actions minimales :

* connexion admin réussie ;
* connexion admin refusée sans enregistrer inutilement de données sensibles ;
* création et modification d’un message ;
* activation d’un message ;
* modification de la Compagnie ;
* création et modification d’un aventurier ;
* activation d’une carte ;
* publication, masquage ou archivage d’une quête ;
* ajout ou suppression d’un administrateur ;
* upload ou suppression d’un média.

Ne pas enregistrer :

* les tokens Cloudflare Access ;
* les cookies ;
* les secrets ;
* l’intégralité de chaque contenu avant/après ;
* des données personnelles inutiles.

Durée de conservation configurable ultérieurement.

## 14. Paramètres du site

Prévoir une configuration pour :

* nom du site ;
* sous-titre ;
* logo ;
* fuseau horaire ;
* message de maintenance ;
* état du site ;
* informations d’accessibilité.

Valeurs initiales :

```text
siteName = Les Routes Oubliées
timezone = Europe/Paris
```

## 15. API publique indicative

```text
GET /api/public/settings
GET /api/public/home
GET /api/public/map
GET /api/public/notebook
GET /api/public/media/{id}
```

Les réponses publiques ne doivent jamais contenir :

* brouillons ;
* emails administrateurs ;
* informations d’audit ;
* chemins internes du serveur ;
* métadonnées de sécurité ;
* tokens ;
* données masquées.

## 16. API admin indicative

### Session

```text
GET  /api/admin/me
```

### Parchemins

```text
GET    /api/admin/home/messages
POST   /api/admin/home/messages
GET    /api/admin/home/messages/{id}
PUT    /api/admin/home/messages/{id}
DELETE /api/admin/home/messages/{id}
POST   /api/admin/home/messages/{id}/activate
```

### Compagnie

```text
GET /api/admin/group
PUT /api/admin/group
```

### Aventuriers

```text
GET    /api/admin/adventurers
POST   /api/admin/adventurers
GET    /api/admin/adventurers/{id}
PUT    /api/admin/adventurers/{id}
DELETE /api/admin/adventurers/{id}
PUT    /api/admin/adventurers/reorder
```

### Carte

```text
GET    /api/admin/map-views
POST   /api/admin/map-views
GET    /api/admin/map-views/{id}
PUT    /api/admin/map-views/{id}
DELETE /api/admin/map-views/{id}
POST   /api/admin/map-views/{id}/activate
```

### Quêtes

```text
GET  /api/admin/quest-tabs
GET  /api/admin/quest-tabs/{id}
PUT  /api/admin/quest-tabs/{id}
POST /api/admin/quest-tabs/{id}/publish
POST /api/admin/quest-tabs/{id}/hide
POST /api/admin/quest-tabs/{id}/archive
```

### Médias

```text
GET    /api/admin/media
POST   /api/admin/media
GET    /api/admin/media/{id}
PUT    /api/admin/media/{id}
DELETE /api/admin/media/{id}
```

### Administrateurs

```text
GET    /api/admin/allowed-emails
POST   /api/admin/allowed-emails
PUT    /api/admin/allowed-emails/{id}
DELETE /api/admin/allowed-emails/{id}
```

### Audit

```text
GET /api/admin/audit-logs
```

Les chemins exacts pourront être affinés sans modifier les règles métier.

## 17. Modèle de données principal

Tables prévues :

```text
site_settings
group_profile
home_messages
adventurers
map_views
quest_tabs
media_assets
admin_allowed_emails
audit_logs
```

Principes :

* clés primaires UUID ;
* contraintes d’unicité explicites ;
* index sur les champs de recherche et de statut pertinents ;
* dates en UTC ;
* migrations Flyway versionnées ;
* aucune dépendance à l’ordre implicite des lignes ;
* contraintes garantissant autant que possible les règles critiques.

## 18. Exigences non fonctionnelles

### 18.1 Sécurité

* authentification Cloudflare Access en amont de l’origine ;
* allowlist backend ;
* backend sans session applicative : chaque requête est validée par son JWT Cloudflare ;
* cookies sécurisés ;
* CSRF actif ;
* CORS restrictif ;
* validation des entrées ;
* sanitation Markdown ;
* contrôle des uploads ;
* secrets hors Git ;
* journalisation prudente ;
* endpoints d’administration protégés.

### 18.2 Accessibilité

Respecter `docs/ACCESSIBILITE.md`.

La cible est :

* RGAA 4.1.2 ;
* WCAG 2.2 niveau AA comme référentiel complémentaire ;
* navigation clavier ;
* focus visible ;
* contraste suffisant ;
* contenu compréhensible sans décoration ;
* alternatives textuelles.

### 18.3 Responsive

Cibles :

* mobile ;
* tablette ;
* desktop.

Seuils indicatifs :

```text
mobile : moins de 768 px
tablette : 768 à 1023 px
desktop : 1024 px et plus
```

Ces valeurs peuvent être ajustées selon le contenu réel.

### 18.4 Performance

Objectifs :

* éviter les images non optimisées ;
* charger paresseusement l’administration ;
* ne pas charger les quêtes masquées dans l’API publique ;
* limiter les dépendances ;
* éviter les requêtes répétitives ;
* paginer les listes admin lorsque cela devient nécessaire ;
* conserver une expérience correcte sur connexion mobile.

### 18.5 Compatibilité

Prendre en charge les versions maintenues des principaux navigateurs modernes.

Ne pas ajouter de compatibilité avec des navigateurs obsolètes au détriment du code courant.

## 19. Données publiques et dépôt public

Le dépôt GitHub est public.

Ne doivent pas être commis :

* les contenus réels exportés de production ;
* les emails administrateurs réels ;
* les secrets ;
* la base de données ;
* les uploads privés ;
* les journaux de production.

Les cartes sont volontairement publiques dans le dépôt.

Les données de démonstration doivent être fictives.

## 20. Découpage en lots

### Lot 1 — Socle

* arborescence ;
* Angular ;
* Spring Boot ;
* Maven Wrapper ;
* PostgreSQL ;
* Flyway ;
* lint ;
* tests initiaux ;
* scripts de développement ;
* documentation de lancement.

### Lot 2 — Authentification

* Cloudflare Access ;
* session ;
* allowlist ;
* amorçage ;
* protection backend ;
* route admin ;
* refus d’accès ;
* tests de sécurité.

### Lot 3 — Modèle de données et API publique

* tables ;
* migrations ;
* services ;
* données de démonstration ;
* endpoints publics ;
* règles de filtrage.

### Lot 4 — Layout public

* header ;
* navigation desktop ;
* navigation mobile ;
* routing ;
* responsive ;
* états de chargement et d’erreur.

### Lot 5 — Accueil

* parchemin ;
* timer ;
* présentation ;
* aventuriers ;
* tests ;
* accessibilité.

### Lot 6 — Carte

* assets ;
* modèle ;
* sélection active ;
* page de contenu ;
* description accessible ;
* administration.

### Lot 7 — Bloc-notes

* cinq quêtes ;
* Markdown ;
* visibilité ;
* publication ;
* page de contenu ;
* administration ;
* sanitation.

### Lot 8 — Médias

* stockage ;
* upload ;
* validation ;
* médiathèque ;
* rattachement aux contenus ;
* suppression contrôlée.

### Lot 9 — Administration complète

* easter egg public menant uniquement à la connexion admin ;
* correction des points d’entrée admin ;
* tableau de bord ;
* formulaires ;
* prévisualisation ;
* gestion des administrateurs ;
* journal d’audit.

### Lot 10 — Accueil administrable

* parchemins ;
* Compagnie ;
* aventuriers ;
* contenus de la page d’accueil ;
* publication et prévisualisation ;
* tests fonctionnels et accessibilité du module.

### Lot 11 — Carte administrable

* fond de carte actif ;
* repères à positionner ;
* ordre et visibilité des visions ;
* prévisualisation de la carte ;
* tests fonctionnels et accessibilité du module.

### Lot 12 — Bloc-notes enrichi

* éditeur Markdown enrichi ;
* prévisualisation ;
* insertion de liens et médias ;
* sanitation et rendu sécurisé ;
* tests du rendu public et de l’édition.

### Lot 13 — Paramètres du site

* nom du site ;
* sous-titre ;
* logo ;
* fuseau horaire ;
* message de maintenance ;
* état du site ;
* informations d’accessibilité.

### Lot 14 — Accessibilité et qualité

Ce lot est un audit final et une consolidation. Les vérifications d’accessibilité et les tests pertinents doivent déjà être intégrés dans chaque lot qui modifie l’interface.

* audit ;
* corrections ;
* tests clavier ;
* tests automatisés ;
* tests end-to-end ;
* revue de sécurité ;
* documentation.

### Lot 15 — Préparation production

* build ;
* configuration ;
* service systemd ;
* proxy ;
* Cloudflare Tunnel ;
* sauvegardes ;
* restauration ;
* supervision ;
* procédure de mise à jour.

## 21. Critères d’acceptation du MVP

Le MVP est accepté lorsque :

* les trois pages de contenu sont disponibles ;
* le menu est adapté au desktop et au mobile ;
* l’accueil affiche le message actif ;
* le compte à rebours fonctionne ;
* un easter egg public permet d’ouvrir la connexion admin sans donner de privilège ;
* la Compagnie est configurable ;
* les aventuriers sont configurables ;
* l’accueil, la Compagnie, les aventuriers, la carte, le bloc-notes et les paramètres sont administrables ;
* une seule carte publiée peut être active ;
* la carte permet de choisir le fond actif et de positionner les repères ;
* les cinq quêtes sont toujours présentes dans l’administration ;
* seules les quêtes publiées et révélées sont publiques ;
* le bloc-notes propose un éditeur Markdown enrichi avec prévisualisation ;
* le Markdown est nettoyé ;
* les médias sont validés ;
* la connexion Cloudflare Access fonctionne ;
* les emails non autorisés sont refusés ;
* le dernier administrateur actif ne peut pas être supprimé ;
* toutes les routes admin sont protégées côté backend ;
* l’interface est navigable au clavier ;
* les principaux parcours sont testés ;
* PostgreSQL conserve les données après redémarrage ;
* les sauvegardes et la restauration sont documentées ;
* aucun secret n’est présent dans Git ;
* le code compile et les tests réussissent.

## 22. Décisions différées non bloquantes

Les éléments suivants seront décidés pendant les lots concernés :

* direction artistique définitive ;
* polices décoratives ;
* domaine public définitif ;
* illustrations finales ;
* taille maximale exacte des uploads ;
* éventuelle galerie avancée.

Ces décisions ne doivent pas bloquer la création du socle.

## 23. Phase 2 éventuelle

Éléments possibles :

* chat Arkhavel ;
* bot Telegram ;
* notifications ;
* galerie plus riche ;
* sons et ambiance ;
* historique éditorial complet ;
* rollback ;
* import/export de contenu ;
* rôles administratifs plus fins.

Aucun de ces éléments ne doit être anticipé dans le MVP au prix d’une complexité supplémentaire.
## Addendum 2026-08-05 - Module Radar d'Aurelune

Le MVP inclut désormais un module connecté `Radar`, accessible depuis l'entrée de menu `Radar` et la route `/radar`.

La page authentifiée s'intitule `Le Radar d'Aurelune`.

Fonctions :

* afficher une carte Leaflet zoomable ;
* exiger l'authentification Cloudflare Access ;
* exiger la sélection définitive d'un aventurier visible, sauf si aucun aventurier n'est disponible ;
* proposer un accès invité authentifié lorsque tous les aventuriers visibles sont déjà attribués ;
* exiger la géolocalisation du navigateur pour afficher la carte ;
* afficher les positions des participants en temps réel ;
* afficher la balise du trésor uniquement lorsque l'administration l'autorise ;
* permettre la consultation des coordonnées, de la précision et de l'heure de relevé.

Règles :

* un aventurier ne peut être attribué qu'à une seule identité Cloudflare ;
* un utilisateur ordinaire ne peut pas modifier son choix après confirmation ;
* seul l'administrateur peut corriger une attribution ;
* les positions des participants ne sont pas persistées ;
* le trésor masqué n'est pas exposé par les API Radar ;
* Radar n'est pas disponible hors ligne et n'est pas inclus dans le snapshot PWA.

La navigation mobile comporte désormais quatre entrées : Accueil, Carte, Carnet et Radar.
## Addendum 2026-12-29 - Accès par section et compta

### Administrateurs limités

* un administrateur est soit **général**, soit **limité** à une liste d’onglets ;
* seuls les administrateurs généraux voient le tableau de bord et l’onglet Administrateurs, nomment d’autres administrateurs et choisissent leurs onglets ;
* un administrateur limité possède au moins un onglet, sans quoi il faut le désactiver ;
* un droit retiré cesse de s’appliquer dès la requête suivante ;
* il reste toujours au moins un administrateur général actif.

### Comptes de la Compagnie

L’onglet public `Comptes`, sur la route `/ledger`, montre qui doit quoi à qui et le solde de chacun. Il est visible de toute personne connectée, invités compris. Il ne montre pas le détail des dépenses et n’est pas disponible hors ligne.

L’onglet d’administration `Compta` permet de saisir :

* les dépenses : payeur, date, libellé, montant et bénéficiaires ;
* leur répartition : égale, en parts, ou en montants exacts ;
* les remboursements effectués ;
* des participants sans fiche d’aventurier, par exemple l’organisateur.

Règles :

* les montants sont en euros, au centime près, et la somme des parts vaut toujours le montant de la dépense ;
* les remboursements proposés soldent tous les comptes en au plus un transfert de moins que le nombre de participants ;
* un aventurier ou un participant présent dans les comptes ne peut pas être supprimé ;
* un aventurier masqué apparaît dans les comptes publics dès qu’une dépense ou un remboursement le concerne ; la saisie le signale et ne le coche jamais d’office ;
* l’application n’effectue aucun paiement : elle tient le compte.

La navigation mobile comporte désormais cinq entrées : Accueil, Carte, Carnet, Radar et Comptes.

## Addendum 2026-12-30 - Remboursements signalés et vue à la place d'un autre

### Remboursement signalé

* Dans les comptes, un aventurier qui doit de l'argent dispose d'un bouton « J'ai remboursé » sur ses propres dettes.
* Signaler ne change aucun solde. La dette reste affichée avec la mention « en attente de validation », visible de tous.
* Un administrateur de la compta valide, ce qui inscrit le remboursement, ou refuse, ce qui retire le signalement.
* Un invité ou un participant ajouté à la main ne peut rien signaler : l'administrateur inscrit le remboursement lui-même.
* Aucun message n'est envoyé. Les signalements apparaissent en tête de l'onglet Compta.

### Voir comme un autre

* Un administrateur général peut ouvrir l'application à la place de toute personne connue : administrateur, aventurier ou invité.
* Il voit exactement les pages et les onglets de cette personne, dans un seul onglet du navigateur.
* Il peut aussi agir. L'action est réelle, et l'audit garde les deux adresses.
* Un bandeau permanent nomme la personne et permet de revenir à son compte.
* Seule la position Radar ne peut pas être publiée à la place d'un autre : l'appareil donnerait la position de l'administrateur.
