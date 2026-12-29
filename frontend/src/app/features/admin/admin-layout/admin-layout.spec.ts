import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AdminAuthService } from '../../../core/auth/admin-auth.service';
import { AdminSession } from '../../../core/auth/admin-session';
import { AdminLayoutShell } from './admin-layout';

const GENERAL: AdminSession = {
  authenticated: true,
  email: 'admin@example.test',
  general: true,
  sections: [],
};

describe('AdminLayout', () => {
  const session = signal<AdminSession | null>(null);

  function render(): HTMLElement {
    TestBed.configureTestingModule({
      imports: [AdminLayoutShell],
      providers: [provideRouter([]), { provide: AdminAuthService, useValue: { session } }],
    });
    const fixture = TestBed.createComponent(AdminLayoutShell);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('exposes the current admin page in the navigation', () => {
    session.set(GENERAL);
    const navigation = render().querySelector('nav') as HTMLElement;

    expect(navigation.textContent).toContain('Tableau de bord');
    expect(navigation.querySelectorAll('a').length).toBe(13);
  });

  it('ne montre à un administrateur limité que ses onglets', () => {
    session.set({ ...GENERAL, general: false, sections: ['RADAR', 'MEDIA'] });
    const links = Array.from(render().querySelectorAll('nav a'));

    expect(links.map((link) => link.textContent?.trim())).toEqual(['Médias', 'Radar']);
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/admin/media', '/admin/radar']);
  });

  it('signale des droits devenus invérifiables', () => {
    session.set(null);
    const compiled = render();

    expect(compiled.querySelector('[role="alert"]')?.textContent).toContain('ne peuvent pas être vérifiés');
    expect(compiled.querySelector('nav')).toBeNull();
  });
});
