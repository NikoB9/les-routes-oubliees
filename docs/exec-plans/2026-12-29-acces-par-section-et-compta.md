# Accès par section et compta de la Compagnie

## Objectif

1. Un administrateur général choisit les onglets d'administration ouverts à chaque autre administrateur.
2. La Compagnie voit qui doit quoi à qui. Un administrateur habilité saisit les dépenses, leur répartition et les remboursements.

## Décisions de l'utilisateur

* Participants : les aventuriers, plus des participants ajoutés à la main sans fiche publique.
* Répartitions : égale, en parts, en montants exacts. Pas de mode pourcentage, les parts le couvrent.
* La synthèse est visible de toute personne connectée, invités compris.
* Seul un administrateur général nomme des administrateurs et choisit leurs onglets.

## Hypothèses retenues

* Euro uniquement, montants entiers en centimes. Jamais de flottant.
* Un seul carnet de comptes, sans archivage ni export.
* Les administrateurs existants deviennent généraux à la migration : personne ne perd d'accès pendant le déploiement. L'administrateur général restreint ensuite les comptes concernés.
* Le tableau de bord et l'onglet Administrateurs sont réservés aux administrateurs généraux.
* La synthèse publique ne contient ni libellé de dépense, ni email. Le détail reste côté administration.

## Lot A : accès par section

### Modèle

Migration `V14__add_admin_access_levels.sql` :

* `admin_allowed_emails.general_admin boolean not null` : `true` pour les lignes existantes, sans valeur par défaut résiduelle ;
* `admin_section_grants(admin_id uuid references admin_allowed_emails(id) on delete cascade, section varchar(32), primary key (admin_id, section))`, avec un `check` sur les valeurs de section.

`enum AdminSection` : `NOTEBOOK, MEDIA, AUDIT, RADAR, PORTAL, HOME, GROUP, ADVENTURERS, MAP, SETTINGS, LEDGER`.

Tableau de bord et Administrateurs sont absents de l'énumération : ils ne sont donc pas délégables par construction.

### Contrôle

Annotation `@RequiresAdminSection(AdminSection[] value)`, posée sur les contrôleurs, surchargée au besoin sur une méthode (la méthode remplace la classe). `AdminAllowlistInterceptor` la lit sur le `HandlerMethod` :

* administrateur inactif ou inconnu : 403 ;
* administrateur général : accès complet ;
* administrateur limité : au moins une section demandée doit lui être attribuée ;
* **annotation absente : administrateur général requis** (refus par défaut) ;
* `/api/admin/me` : tout administrateur actif, par une annotation dédiée explicite.

Les droits sont relus en base à chaque requête : un retrait prend effet immédiatement.

Lectures partagées, `GET` de liste uniquement :

| Ressource | Sections qui peuvent lire |
| --- | --- |
| `GET /api/admin/media` | MEDIA, NOTEBOOK, HOME, GROUP, MAP, SETTINGS, RADAR |
| `GET /api/admin/adventurers` | ADVENTURERS, PORTAL |
| `GET /api/admin/settings` | SETTINGS, HOME |

Les écritures de ces ressources n'appartiennent qu'à leur propre section.

### API

* `GET /api/admin/me` : `{ authenticated, email, general, sections: AdminSection[] }`.
* `GET /api/admin/allowed-emails` : chaque élément gagne `general` et `sections`.
* `POST` et `PUT /api/admin/allowed-emails` : gagnent `general` (`Boolean` obligatoire, absent = 400) et `sections` (obligatoire). Général implique `sections` vide, limité en exige au moins une ; sinon 400.
* `PUT` exige `expectedUpdatedAt`, la version lue : 409 si la fiche a changé depuis.
* Il reste toujours au moins un administrateur **général** actif. Le rétrograder, le désactiver ou le supprimer rend 409.
* L'amorçage crée des administrateurs généraux.
* L'audit consigne le niveau et les sections attribués.

### Interface

* Un registre unique des onglets (chemin, libellé, section) alimente navigation et gardes de route.
* La navigation ne montre que les onglets ouverts. `/admin` mène au tableau de bord, ou au premier onglet ouvert pour un administrateur limité.
* Une route non autorisée mène à `/admin/forbidden`. Le backend reste seul juge.
* Administrateurs : choix « Administrateur général » ou « Accès limité », puis cases à cocher des onglets, à la création et en modification.

## Lot B : compta

### Modèle

Migration `V15__create_ledger.sql` :

* `ledger_participants(id, adventurer_id null unique references adventurers(id), external_name varchar(160) null, created_at)` : exactement un des deux champs est renseigné. Le nom d'un aventurier est toujours lu sur sa fiche. La migration inscrit les aventuriers existants ; la création d'une fiche inscrit le nouveau.
* `ledger_expenses(id, label varchar(160), amount_cents bigint > 0, paid_by, spent_on date, split_mode in EQUAL|SHARES|AMOUNTS, created_by varchar(320), created_at, updated_at)`.
* `ledger_expense_splits(expense_id on delete cascade, participant_id, shares integer null > 0, owed_cents bigint >= 0, primary key (expense_id, participant_id))`.
* `ledger_settlements(id, from_participant, to_participant, amount_cents > 0, settled_on date, created_by, created_at)`, avec deux participants distincts.

Supprimer un aventurier jamais utilisé supprime aussi son participant. S'il figure dans les comptes, la suppression rend 409 avec un message clair.

### Calculs

Fonctions pures, sans Spring ni base :

* **Répartition** : le serveur calcule les centimes dus. Égale et parts utilisent la méthode du plus fort reste, départagée par l'ordre des participants. La somme des parts vaut toujours exactement le montant. En montants exacts, une somme différente du total rend 400.
* **Solde** = payé − dû + remboursements versés − remboursements reçus. La somme des soldes vaut toujours zéro.
* **Transferts proposés** : le plus gros débiteur paie le plus gros créancier, jusqu'à zéro. Au plus n − 1 transferts, ordre déterministe.

Bornes : montant de 1 à 100 000 000 centimes, parts de 1 à 1 000, au moins un bénéficiaire, pas de doublon. Le payeur n'est pas forcément bénéficiaire.

### API

Types communs :

```text
LedgerPerson  { participantId, name }
LedgerBalance { participantId, name, paidCents, owedCents, balanceCents }
LedgerTransfer{ from: LedgerPerson, to: LedgerPerson, amountCents }
```

* `GET /api/ledger/summary` (`ROLE_USER`, `no-store`) : `{ totalCents, balances: LedgerBalance[], transfers: LedgerTransfer[] }`. `balances` ne contient que les participants présents dans au moins une dépense ou un remboursement.
* `GET /api/admin/ledger` (section LEDGER, `no-store`) :

```text
{
  totalCents, balances, transfers,
  participants: [{ id, name, adventurerId | null, hidden, removable }],
  expenses: [{ id, label, amountCents, paidBy: LedgerPerson, spentOn, splitMode,
               splits: [{ participantId, name, shares | null, owedCents }] }],
  settlements: [{ id, from, to, amountCents, settledOn }]
}
```

* `POST /api/admin/ledger/expenses`, `PUT` et `DELETE /api/admin/ledger/expenses/{id}`. Corps : `{ label, amountCents, paidBy, spentOn, splitMode, splits: [{ participantId, shares | null, amountCents | null }] }`. `shares` est requis en `SHARES` seulement, `amountCents` en `AMOUNTS` seulement ; un champ hors mode rend 400.
* Le corps du `PUT` est `{ expectedUpdatedAt, expense }`, où `expense` est le corps ci-dessus : 409 si la dépense a changé depuis. Chaque dépense rendue porte `updatedAt`.
* `POST /api/admin/ledger/settlements` : `{ from, to, amountCents, settledOn }`. `DELETE /api/admin/ledger/settlements/{id}`.
* `POST /api/admin/ledger/participants`, `PUT /api/admin/ledger/participants/{id}` : `{ name }`. `DELETE` idem. Ces trois opérations ne touchent que les participants externes ; un participant utilisé ne se supprime pas (409).
* **Toute écriture renvoie le même corps complet que `GET /api/admin/ledger`** avec un statut 200, afin que l'écran n'ait jamais à recalculer.
* `spentOn` et `settledOn` : dates ISO `YYYY-MM-DD`. Chaque écriture est auditée, sans montant ni nom.

### Interface

* Public : route `/ledger`, onglet « Comptes ». Les remboursements à faire d'abord (« X doit 12,50 € à Y »), puis le tableau des soldes. États chargement, erreur, vide, et « Tout est réglé ». Aucune copie hors ligne : ni snapshot, ni IndexedDB, ni `ngsw-config.json`.
* Administration : route `/admin/ledger`, onglet « Compta ». Saisie d'une dépense avec aperçu de la répartition et contrôle du reste à répartir, liste modifiable, remboursement en un clic depuis un transfert proposé, saisie libre d'un remboursement, gestion des participants externes. Confirmation avant suppression.
* Montants saisis à la française (`12,50`), convertis en centimes sans flottant.
* Une fiche d'aventurier masquée est signalée et n'est jamais cochée d'office : son nom deviendrait public.
* La couleur ne porte jamais seule le sens d'un solde.

## Risques

* **Escalade de droits** : refus par défaut et test qui parcourt tous les contrôleurs `/api/admin/**`.
* **Perte d'accès total** : invariant du dernier administrateur général, sous le verrou existant.
* **Centimes perdus** : invariants testés sur de nombreuses combinaisons.
* **Pages cassées par un accès limité** : lectures partagées testées section par section.

## Validation

- [x] Backend : `./mvnw verify`
- [x] Frontend : lint, tests, build
- [x] Playwright `@a11y`, avec les nouvelles pages
- [x] Parcours réel : backend, base et frontend lancés, administrateur limité puis compta
- [x] Revues sécurité, accessibilité, cohérence et tests
- [x] Documentation : `PLAN_FINAL.md`, `ARCHITECTURE.md`, `AGENTS.md`
