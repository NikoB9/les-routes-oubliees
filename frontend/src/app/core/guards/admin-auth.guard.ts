import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { AdminAuthService } from '../auth/admin-auth.service';

export const adminAuthGuard: CanActivateFn = () => {
  const authService = inject(AdminAuthService);
  const router = inject(Router);

  return authService.currentSession().pipe(
    map((session) => (session.authenticated ? true : router.createUrlTree(['/admin/forbidden']))),
    // Le service oublie les droits sur un refus. S'il en reste, seule la lecture a échoué :
    // une coupure réseau entre deux onglets ne doit pas passer pour un accès refusé.
    catchError(() =>
      of(
        authService.session()
          ? true
          : router.createUrlTree(['/admin/forbidden'], {
              queryParams: { error: 'access_denied' },
            }),
      ),
    ),
  );
};
