import { Type } from '@angular/core';

import { AdminSection, AdminSession } from '../../core/auth/admin-session';

export interface AdminTab {
  readonly path: string;
  readonly label: string;
  readonly title: string;
  /** `null` : onglet réservé aux administrateurs généraux, donc jamais délégable. */
  readonly section: AdminSection | null;
  readonly loadComponent: () => Promise<Type<unknown>>;
}

export type GrantableAdminTab = AdminTab & { readonly section: AdminSection };

/**
 * Registre unique des onglets d'administration, dans l'ordre d'affichage. La navigation, les
 * routes et leurs gardes, l'onglet d'arrivée et les cases à cocher des droits en découlent.
 */
export const adminTabs: readonly AdminTab[] = [
  {
    path: 'dashboard',
    label: 'Tableau de bord',
    title: 'Administration - Les Routes Oubliées',
    section: null,
    loadComponent: () =>
      import('./pages/dashboard/admin-dashboard-page').then((module) => module.AdminDashboardPage),
  },
  {
    path: 'notebook',
    label: 'Quêtes',
    title: 'Quêtes admin - Les Routes Oubliées',
    section: 'NOTEBOOK',
    loadComponent: () =>
      import('./pages/notebook/admin-notebook-page').then((module) => module.AdminNotebookPage),
  },
  {
    path: 'media',
    label: 'Médias',
    title: 'Médias admin - Les Routes Oubliées',
    section: 'MEDIA',
    loadComponent: () => import('./pages/media/media-page').then((module) => module.AdminMediaPage),
  },
  {
    path: 'administrators',
    label: 'Administrateurs',
    title: 'Administrateurs - Les Routes Oubliées',
    section: null,
    loadComponent: () =>
      import('./pages/administrators/administrators-page').then(
        (module) => module.AdminAdministratorsPage,
      ),
  },
  {
    path: 'view-as',
    label: 'Voir comme',
    title: 'Voir comme un autre - Les Routes Oubliées',
    section: null,
    loadComponent: () =>
      import('./pages/view-as/admin-view-as-page').then((module) => module.AdminViewAsPage),
  },
  {
    path: 'audit',
    label: 'Audit',
    title: 'Audit admin - Les Routes Oubliées',
    section: 'AUDIT',
    loadComponent: () =>
      import('./pages/audit/admin-audit-page').then((module) => module.AdminAuditPage),
  },
  {
    path: 'radar',
    label: 'Radar',
    title: 'Radar admin - Les Routes Oubliées',
    section: 'RADAR',
    loadComponent: () => import('./pages/radar/radar-page').then((module) => module.AdminRadarPage),
  },
  {
    path: 'portal',
    label: 'Portail',
    title: 'Identités portail - Les Routes Oubliées',
    section: 'PORTAL',
    loadComponent: () =>
      import('./pages/portal/admin-portal-page').then((module) => module.AdminPortalPage),
  },
  {
    path: 'home',
    label: 'Accueil',
    title: 'Accueil admin - Les Routes Oubliées',
    section: 'HOME',
    loadComponent: () =>
      import('./pages/home/admin-home-page').then((module) => module.AdminHomePage),
  },
  {
    path: 'group',
    label: 'Compagnie',
    title: 'Compagnie admin - Les Routes Oubliées',
    section: 'GROUP',
    loadComponent: () =>
      import('./pages/company/admin-company-page').then((module) => module.AdminCompanyPage),
  },
  {
    path: 'adventurers',
    label: 'Aventuriers',
    title: 'Aventuriers admin - Les Routes Oubliées',
    section: 'ADVENTURERS',
    loadComponent: () =>
      import('./pages/adventurers/admin-adventurers-page').then(
        (module) => module.AdminAdventurersPage,
      ),
  },
  {
    path: 'map',
    label: 'Carte',
    title: 'Carte admin - Les Routes Oubliées',
    section: 'MAP',
    loadComponent: () => import('./pages/map/admin-map-page').then((module) => module.AdminMapPage),
  },
  {
    path: 'ledger',
    label: 'Compta',
    title: 'Compta admin - Les Routes Oubliées',
    section: 'LEDGER',
    loadComponent: () =>
      import('./pages/ledger/admin-ledger-page').then((module) => module.AdminLedgerPage),
  },
  {
    path: 'settings',
    label: 'Paramètres',
    title: 'Paramètres admin - Les Routes Oubliées',
    section: 'SETTINGS',
    loadComponent: () =>
      import('./pages/settings/admin-settings-page').then((module) => module.AdminSettingsPage),
  },
];

export const grantableAdminTabs: readonly GrantableAdminTab[] = adminTabs.filter(
  (tab): tab is GrantableAdminTab => tab.section !== null,
);

export function openAdminTabs(session: AdminSession | null): readonly AdminTab[] {
  if (!session) {
    return [];
  }
  return adminTabs.filter(
    ({ section }) => session.general || (section !== null && session.sections.includes(section)),
  );
}
