# Remboursements déclarés et vue à la place d'un autre

## Objectif

1. Une personne qui doit de l'argent signale qu'elle a remboursé. Un administrateur de la compta valide ou refuse.
2. Un administrateur général ouvre l'application à la place de n'importe quel utilisateur, pour la tester.

## Décisions de l'utilisateur

* Seul un administrateur inscrit un remboursement. Une déclaration ne change aucun solde.
* À la place d'un autre, l'administrateur général peut regarder **et agir**. L'audit garde les deux adresses.

## Lot A : remboursement déclaré

Migration `V16__add_ledger_repayments.sql` : table `ledger_repayments`, une ligne par déclaration en attente, unique par couple débiteur et créancier. La ligne disparaît une fois traitée ; l'audit garde la trace.

* `POST /api/ledger/repayments` `{ to, amountCents }` : le débiteur est déduit de l'identité connectée, jamais de la requête. Le montant doit être celui d'un remboursement à faire. Une personne sans aventurier reçoit 403.
* `POST /api/admin/ledger/repayments/{id}/acceptance` : inscrit le remboursement et retire la déclaration dans la même transaction. Un second appel reçoit 404.
* `DELETE /api/admin/ledger/repayments/{id}` : refuse la déclaration.
* Une écriture manuelle entre les deux mêmes personnes est refusée (409) tant qu'une déclaration attend, pour ne pas compter deux fois le même argent.
* La synthèse publique ajoute `viewerParticipantId` et `pendingRepayments`.

## Lot B : vue à la place d'un autre

Migration `V17__add_audit_impersonation.sql` : `audit_logs.impersonated_by`.

* Le navigateur envoie l'en-tête `X-LRO-View-As`, qui contient un identifiant technique. Il est propre à l'onglet (`sessionStorage`) et ne donne aucun droit par lui-même.
* À chaque requête, le backend valide d'abord le JWT, vérifie que **ce** compte est administrateur général actif, puis lit l'adresse visée en base. Tout le reste de l'application voit la personne visée et ses droits exacts.
* En-tête présent mais refusé : 403 avec le code `view-as-refused`. Jamais de repli silencieux sur le vrai compte, qui ferait écrire sous le mauvais nom.
* Un en-tête plutôt qu'un cookie : un cookie vaudrait pour tous les onglets, et une page ouverte avant l'essai agirait à la place d'un autre sans l'afficher.
* `GET /api/admin/view-as` liste les personnes, `POST /api/admin/view-as` contrôle le choix et l'inscrit à l'audit. Administrateurs généraux seulement.
* Exception : la position GPS Radar ne peut être ni publiée ni retirée à la place d'un autre. L'appareil donne la position de l'administrateur, pas celle de la personne.
* Le flux SSE Radar ne porte pas d'en-tête : la page utilise son sondage de secours pendant l'essai.
* Un bandeau permanent nomme la personne et permet de revenir à son compte. Le dialogue de choix du personnage, qui rend le reste inerte, offre la même sortie.

## Validations

* [x] Backend : table des droits, déclarations, doubles validations, usurpation refusée à un limité et à un non-administrateur, JWT réel.
* [x] Frontend : lint, tests, build, Playwright `@a11y`.
* [x] Application réelle avec PostgreSQL.
* [x] Revues de code, de sécurité et d'accessibilité.
