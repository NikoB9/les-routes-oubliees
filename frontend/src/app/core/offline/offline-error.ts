import { HttpErrorResponse } from '@angular/common/http';

/** `504` est la réponse du service worker à une requête qu'il n'a pas pu relayer. */
export function isOfflineError(error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse)) {
    return false;
  }
  const browserReportsOffline = typeof navigator !== 'undefined' && !navigator.onLine;
  return browserReportsOffline || error.status === 0 || error.status === 504;
}
