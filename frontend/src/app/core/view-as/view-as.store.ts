import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

export interface ViewedPerson {
  readonly id: string;
  readonly name: string;
}

const STORAGE_KEY = 'lro-view-as';

/**
 * Personne à la place de laquelle un administrateur général ouvre l'application.
 *
 * Le choix vit dans `sessionStorage`, donc dans un seul onglet : une page ouverte avant l'essai
 * continue d'agir sous le vrai compte. Il ne contient aucun droit, le backend revérifie le compte
 * réel à chaque requête.
 *
 * `person` est lue une seule fois, au démarrage. Entrer et sortir rechargent l'application : aucune
 * donnée de l'un ne reste affichée chez l'autre.
 */
@Injectable({ providedIn: 'root' })
export class ViewAsStore {
  private readonly document = inject(DOCUMENT);

  readonly person = signal(readStoredPerson()).asReadonly();
  /** Le backend a refusé la vue : droits retirés ou personne supprimée. */
  readonly refused = signal(false);

  enter(person: ViewedPerson, landingUrl: string): void {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ id: person.id, name: person.name }));
    this.reloadAt(landingUrl);
  }

  leave(): void {
    sessionStorage.removeItem(STORAGE_KEY);
    this.reloadAt('/admin/view-as');
  }

  reloadAt(url: string): void {
    this.document.location.assign(url);
  }
}

function readStoredPerson(): ViewedPerson | null {
  try {
    const stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<ViewedPerson> | null;
    return typeof stored?.id === 'string' && typeof stored.name === 'string'
      ? { id: stored.id, name: stored.name }
      : null;
  } catch {
    return null;
  }
}
