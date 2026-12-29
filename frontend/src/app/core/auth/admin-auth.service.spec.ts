import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AdminAuthService } from './admin-auth.service';

const SESSION = { authenticated: true, email: 'admin@example.test', general: false, sections: ['MAP'] };

describe('AdminAuthService', () => {
  let service: AdminAuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AdminAuthService);
    http = TestBed.inject(HttpTestingController);
    service.currentSession().subscribe();
    http.expectOne('/api/admin/me').flush(SESSION);
  });

  function failNextRead(status: number) {
    service.currentSession().subscribe({ error: () => undefined });
    http.expectOne('/api/admin/me').flush({}, { status, statusText: 'Error' });
  }

  it('retient les droits lus', () => {
    expect(service.session()).toEqual(SESSION);
  });

  it.each([401, 403])('oublie les droits après un refus %i', (status) => {
    failNextRead(status);
    expect(service.session()).toBeNull();
  });

  it('garde les derniers droits lors d’une panne passagère', () => {
    failNextRead(503);
    expect(service.session()).toEqual(SESSION);
  });
});
