import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ViewAsBannerComponent } from './view-as-banner';
import { viewAsInterceptor } from './view-as.interceptor';
import { ViewAsStore } from './view-as.store';

const SORNE = { id: '11111111-1111-1111-1111-111111111111', name: 'Sorne' };
const HEADER = 'X-LRO-View-As';

describe('vue à la place d’un autre', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [ViewAsBannerComponent],
      providers: [provideHttpClient(withInterceptors([viewAsInterceptor])), provideHttpClientTesting()],
    });
  });

  afterEach(() => sessionStorage.clear());

  function sentHeader(url: string): string | null {
    TestBed.inject(HttpClient).get(url).subscribe();
    const request = TestBed.inject(HttpTestingController).expectOne(url);
    request.flush({});
    return request.request.headers.get(HEADER);
  }

  function banner() {
    const fixture = TestBed.createComponent(ViewAsBannerComponent);
    fixture.detectChanges();
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  it('n’ajoute rien aux appels d’un compte ordinaire', () => {
    expect(sentHeader('/api/portal/me')).toBeNull();
    expect(banner().root.textContent?.trim()).toBe('');
  });

  it('désigne la personne sur les API humaines seulement', () => {
    sessionStorage.setItem('lro-view-as', JSON.stringify(SORNE));

    expect(sentHeader('/api/portal/me')).toBe(SORNE.id);
    expect(sentHeader('https://autre.example.test/api/portal/me')).toBeNull();
    expect(sentHeader('/api/integrations/home-assistant/radar/treasure-position')).toBeNull();
  });

  it('n’agit pas à la place d’un autre avant que l’application soit rechargée', () => {
    const store = TestBed.inject(ViewAsStore);
    const reload = vi.spyOn(store, 'reloadAt').mockImplementation(() => undefined);

    store.enter(SORNE, '/admin');

    expect(reload).toHaveBeenCalledWith('/admin');
    expect(sentHeader('/api/portal/me')).toBeNull();
    expect(JSON.parse(sessionStorage.getItem('lro-view-as') ?? 'null')).toEqual(SORNE);
  });

  it('nomme la personne et rend son compte à l’administrateur', () => {
    sessionStorage.setItem('lro-view-as', JSON.stringify(SORNE));
    const { root } = banner();
    const reload = vi.spyOn(TestBed.inject(ViewAsStore), 'reloadAt').mockImplementation(() => undefined);
    expect(root.textContent).toContain('à la place de Sorne');

    root.querySelector('button')?.click();

    expect(sessionStorage.getItem('lro-view-as')).toBeNull();
    expect(reload).toHaveBeenCalledWith('/admin/view-as');
  });

  it('signale une vue refusée, sans la confondre avec un simple accès interdit', () => {
    sessionStorage.setItem('lro-view-as', JSON.stringify(SORNE));
    const { fixture, root } = banner();
    const refuse = (body: object) => {
      TestBed.inject(HttpClient).get('/api/x').subscribe({ error: () => undefined });
      TestBed.inject(HttpTestingController)
        .expectOne('/api/x')
        .flush(body, { status: 403, statusText: 'Forbidden' });
      fixture.detectChanges();
    };

    refuse({ status: 403 });
    expect(root.querySelector('[role="alert"]')).toBeNull();
    refuse({ code: 'view-as-refused' });
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Revenez à votre compte');
    expect(root.querySelector('button')).not.toBeNull();
  });

  it.each(['{', '"texte"', '{"id": 3}'])('ignore une valeur illisible : %s', (stored) => {
    sessionStorage.setItem('lro-view-as', stored);
    expect(TestBed.inject(ViewAsStore).person()).toBeNull();
  });
});
