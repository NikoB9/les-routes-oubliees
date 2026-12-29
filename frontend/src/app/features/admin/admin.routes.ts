import { Routes } from '@angular/router';

import { adminAuthGuard } from '../../core/guards/admin-auth.guard';
import { adminLandingGuard, adminTabGuard } from './admin-tab.guards';
import { adminTabs } from './admin-tabs';

export const adminRoutes: Routes = [
  {
    path: 'forbidden',
    loadComponent: () =>
      import('./admin-forbidden-page/admin-forbidden-page').then((module) => module.AdminForbiddenPage),
    title: 'Accès refusé - Les Routes Oubliées',
  },
  {
    path: '',
    canActivate: [adminAuthGuard],
    // Les droits sont relus à chaque changement d'onglet : un retrait se voit sans recharger.
    runGuardsAndResolvers: 'always',
    loadComponent: () => import('./admin-layout/admin-layout').then((module) => module.AdminLayoutShell),
    children: [
      { path: '', pathMatch: 'full', canActivate: [adminLandingGuard], children: [] },
      ...adminTabs.map((tab) => ({
        path: tab.path,
        title: tab.title,
        canActivate: [adminTabGuard(tab)],
        loadComponent: tab.loadComponent,
      })),
      {
        path: '**',
        loadComponent: () =>
          import('./pages/not-found/admin-not-found-page').then((module) => module.AdminNotFoundPage),
        title: 'Section admin indisponible - Les Routes Oubliées',
      },
    ],
  },
];
