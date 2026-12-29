import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';

import { AdminAuthService } from '../../core/auth/admin-auth.service';
import { AdminSession } from '../../core/auth/admin-session';
import { adminAuthGuard } from '../../core/guards/admin-auth.guard';
import { adminRoutes } from './admin.routes';

@Component({ template: '' })
class EmptyPage {}

describe('adminRoutes', () => {
  it('declares every admin section explicitly below the protected layout', () => {
    expect(adminRoutes.map((route) => route.path)).toEqual(['forbidden', '']);
    const protectedRoute = adminRoutes[1];
    expect(protectedRoute.canActivate).toContain(adminAuthGuard);
    expect(protectedRoute.children?.map((route) => route.path)).toEqual([
      '',
      'dashboard',
      'notebook',
      'media',
      'administrators',
      'view-as',
      'audit',
      'radar',
      'portal',
      'home',
      'group',
      'adventurers',
      'map',
      'ledger',
      'settings',
      '**',
    ]);
  });

  it('lazy loads the layout and every concrete page', () => {
    const protectedRoute = adminRoutes[1];
    expect(protectedRoute.loadComponent).toBeTypeOf('function');
    for (const route of protectedRoute.children?.filter((child) => child.path && child.path !== '**') ?? []) {
      expect(route.loadComponent).toBeTypeOf('function');
      expect(route.title).toBeTruthy();
      expect(route.canActivate).toHaveLength(1);
    }
  });

  describe('navigation selon les droits', () => {
    let session: AdminSession;

    beforeEach(() => {
      session = {
        authenticated: true,
        email: 'admin@example.test',
        general: false,
        sections: ['MAP', 'MEDIA'],
      };
      const protectedRoute = adminRoutes[1];
      TestBed.configureTestingModule({
        providers: [
          {
            provide: AdminAuthService,
            useValue: { session: () => session, currentSession: () => of(session) },
          },
          // Les pages réelles appellent l'API : seules les gardes sont à l'épreuve ici.
          provideRouter([
            {
              path: 'admin',
              children: [
                { path: 'forbidden', component: EmptyPage },
                {
                  path: '',
                  canActivate: protectedRoute.canActivate,
                  runGuardsAndResolvers: protectedRoute.runGuardsAndResolvers,
                  children: protectedRoute.children?.map((route) =>
                    route.loadComponent
                      ? { ...route, loadComponent: undefined, component: EmptyPage }
                      : route,
                  ),
                },
              ],
            },
          ]),
        ],
      });
    });

    async function urlAfter(...urls: string[]): Promise<string> {
      const harness = await RouterTestingHarness.create();
      for (const url of urls) {
        await harness.navigateByUrl(url);
      }
      return TestBed.inject(Router).url;
    }

    it('mène un administrateur limité à son premier onglet ouvert', async () => {
      expect(await urlAfter('/admin')).toBe('/admin/media');
    });

    it('mène un administrateur général au tableau de bord', async () => {
      session = { ...session, general: true, sections: [] };
      expect(await urlAfter('/admin')).toBe('/admin/dashboard');
    });

    it('ouvre un onglet attribué', async () => {
      expect(await urlAfter('/admin/map')).toBe('/admin/map');
    });

    it.each(['/admin/audit', '/admin/dashboard', '/admin/administrators'])(
      'refuse %s à un administrateur limité',
      async (url) => {
        expect(await urlAfter(url)).toBe('/admin/forbidden');
      },
    );

    it('tient compte d’un retrait dès le changement d’onglet suivant', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/admin/media');
      session = { ...session, sections: ['MEDIA'] };
      await harness.navigateByUrl('/admin/map');

      expect(TestBed.inject(Router).url).toBe('/admin/forbidden');
    });

    it('laisse passer une adresse inconnue vers la page introuvable', async () => {
      expect(await urlAfter('/admin/inconnue')).toBe('/admin/inconnue');
    });
  });
});
