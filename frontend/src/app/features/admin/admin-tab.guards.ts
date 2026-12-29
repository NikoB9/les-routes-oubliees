import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AdminAuthService } from '../../core/auth/admin-auth.service';
import { AdminTab, openAdminTabs } from './admin-tabs';

/** S'exécute après `adminAuthGuard`, qui vient de relire les droits. */
export function adminTabGuard(tab: AdminTab): CanActivateFn {
  return () =>
    openAdminTabs(inject(AdminAuthService).session()).includes(tab) ||
    inject(Router).createUrlTree(['/admin/forbidden']);
}

/** `/admin` mène au premier onglet ouvert, qui est le tableau de bord pour un général. */
export const adminLandingGuard: CanActivateFn = () => {
  const landing = openAdminTabs(inject(AdminAuthService).session()).at(0);
  return inject(Router).createUrlTree(['/admin', landing?.path ?? 'forbidden']);
};
