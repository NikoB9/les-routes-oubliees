import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { tap } from 'rxjs';

import { AdminSession } from './admin-session';

@Injectable({ providedIn: 'root' })
export class AdminAuthService {
  private readonly http = inject(HttpClient);
  private readonly knownSession = signal<AdminSession | null>(null);

  /** Derniers droits lus. Ils pilotent l'affichage seulement : le backend reste seul juge. */
  readonly session = this.knownSession.asReadonly();

  currentSession() {
    return this.http.get<AdminSession>('/api/admin/me').pipe(
      tap({
        next: (session) => this.knownSession.set(session.authenticated ? session : null),
        error: (error: unknown) => {
          if (isRefusal(error)) {
            this.knownSession.set(null);
          }
        },
      }),
    );
  }
}

function isRefusal(error: unknown): boolean {
  return error instanceof HttpErrorResponse && (error.status === 401 || error.status === 403);
}
