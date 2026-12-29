import { HttpErrorResponse } from '@angular/common/http';

/**
 * Détail `problem+json` d'un refus, ou `fallback`. Seuls les 4xx sont relayés : le détail
 * d'une erreur serveur peut révéler des informations techniques.
 */
export function problemDetail(error: unknown, fallback: string): string {
  if (!(error instanceof HttpErrorResponse) || error.status < 400 || error.status >= 500) {
    return fallback;
  }
  const problem = error.error as { detail?: unknown } | null;
  const detail = typeof problem?.detail === 'string' ? problem.detail.trim() : '';
  return detail || fallback;
}
