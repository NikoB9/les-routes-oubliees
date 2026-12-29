import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ViewAsStore } from '../../../../core/view-as/view-as.store';
import { AdminViewAsPerson } from '../../admin-view-as-api.service';
import { AdminViewAsPage } from './admin-view-as-page';

const URL = '/api/admin/view-as';
const SORNE: AdminViewAsPerson = {
  id: 'person-1',
  email: 'sorne@example.test',
  adminLabel: null,
  adventurerName: 'Sorne',
  accessMode: 'ADVENTURER',
  adminLevel: 'LIMITED',
};
const GUEST: AdminViewAsPerson = {
  id: 'person-2',
  email: 'invite@example.test',
  adminLabel: null,
  adventurerName: null,
  accessMode: 'GUEST',
  adminLevel: 'NONE',
};

describe('AdminViewAsPage', () => {
  function open() {
    TestBed.configureTestingModule({
      imports: [AdminViewAsPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const enter = vi.spyOn(TestBed.inject(ViewAsStore), 'enter').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(AdminViewAsPage);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    return { http, enter, root, update: () => fixture.detectChanges() };
  }

  it('décrit chaque personne et ouvre la page qui lui correspond', () => {
    const { http, enter, root, update } = open();
    http.expectOne(URL).flush([SORNE, GUEST]);
    update();
    const items = Array.from(root.querySelectorAll('li')).map((li) => li.textContent?.replace(/\s+/g, ' '));
    expect(items[0]).toContain('aventurier, administrateur limité');
    expect(items[1]).toContain('invité');

    const buttons = root.querySelectorAll<HTMLButtonElement>('li button');
    buttons[0].click();
    buttons[1].click();
    const request = http.expectOne({ url: URL, method: 'POST' });
    expect(request.request.body).toEqual({ personId: 'person-1' });
    request.flush(SORNE);
    expect(enter).toHaveBeenCalledExactlyOnceWith({ id: 'person-1', name: 'Sorne' }, '/admin');
  });

  it('reste sur le vrai compte si le serveur refuse', () => {
    const { http, enter, root, update } = open();
    http.expectOne(URL).flush([GUEST]);
    update();
    root.querySelector<HTMLButtonElement>('li button')?.click();
    http
      .expectOne({ url: URL, method: 'POST' })
      .flush({ detail: 'Personne introuvable.' }, { status: 404, statusText: 'Not Found' });
    update();

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Personne introuvable.');
    expect(enter).not.toHaveBeenCalled();
    expect(root.querySelector<HTMLButtonElement>('li button')?.disabled).toBe(false);
  });
});
