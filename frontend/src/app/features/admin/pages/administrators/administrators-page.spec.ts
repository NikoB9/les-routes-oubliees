import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { AdminAllowedEmail } from '../../admin-api.models';
import { AdminApiService } from '../../admin-api.service';
import { AdminAdministratorsPage } from './administrators-page';

const ADMINISTRATOR: AdminAllowedEmail = {
  id: 'admin-1',
  email: 'admin@example.test',
  label: 'Organisation',
  active: true,
  general: true,
  sections: [],
  createdAt: '2026-09-14T10:00:00Z',
  updatedAt: '2026-09-14T10:00:00Z',
};

const LIMITED_ADMINISTRATOR: AdminAllowedEmail = {
  ...ADMINISTRATOR,
  id: 'admin-2',
  email: 'limite@example.test',
  label: null,
  general: false,
  sections: ['MAP'],
};

interface AdministratorsHarness {
  toggleAllowedEmail(item: AdminAllowedEmail): void;
}

describe('AdminAdministratorsPage', () => {
  let updateResponse: () => Observable<AdminAllowedEmail>;
  let payloads: unknown[];

  beforeEach(async () => {
    updateResponse = () => of({ ...ADMINISTRATOR, active: false });
    payloads = [];
    await TestBed.configureTestingModule({
      imports: [AdminAdministratorsPage],
      providers: [
        {
          provide: AdminApiService,
          useValue: {
            listAllowedEmails: () => of([ADMINISTRATOR, LIMITED_ADMINISTRATOR]),
            createAllowedEmail: (payload: unknown) => {
              payloads.push(payload);
              return of({ ...LIMITED_ADMINISTRATOR, id: 'admin-3', email: 'nouveau@example.test' });
            },
            updateAllowedEmail: (id: string, payload: unknown) => {
              payloads.push({ id, ...(payload as object) });
              return updateResponse();
            },
            deleteAllowedEmail: () => of(undefined),
          },
        },
      ],
    }).compileComponents();
  });

  it('nomme chaque action avec l’adresse concernée', () => {
    const fixture = TestBed.createComponent(AdminAdministratorsPage);
    fixture.detectChanges();
    const buttons = fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>;
    const labels = Array.from(buttons).map((button) => button.textContent?.trim());

    expect(labels).toContain('Désactiver admin@example.test');
    expect(labels).toContain('Supprimer admin@example.test');
  });

  it('relaie le détail 409 expliquant l’invariant du dernier administrateur actif', () => {
    updateResponse = () =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { detail: 'Le dernier administrateur actif ne peut pas être désactivé.' },
          }),
      );
    const fixture = TestBed.createComponent(AdminAdministratorsPage);
    const component = fixture.componentInstance as unknown as AdministratorsHarness;

    component.toggleAllowedEmail(ADMINISTRATOR);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'Le dernier administrateur actif ne peut pas être désactivé.',
    );
  });

  it('ne révèle jamais le détail technique d’une erreur serveur', () => {
    updateResponse = () =>
      throwError(
        () => new HttpErrorResponse({ status: 500, error: { detail: 'secret-database-error' } }),
      );
    const fixture = TestBed.createComponent(AdminAdministratorsPage);
    const component = fixture.componentInstance as unknown as AdministratorsHarness;

    component.toggleAllowedEmail(ADMINISTRATOR);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('secret-database-error');
    expect(fixture.nativeElement.textContent).toContain('Impossible de traiter');
  });

  function render() {
    const fixture = TestBed.createComponent(AdminAdministratorsPage);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    return {
      root,
      update: () => fixture.detectChanges(),
      choice: (scope: ParentNode, label: string) =>
        Array.from(scope.querySelectorAll('label'))
          .find((item) => item.textContent?.trim().startsWith(label))
          ?.querySelector('input') as HTMLInputElement,
      button: (label: string) =>
        Array.from(root.querySelectorAll('button')).find(
          (item) => item.textContent?.trim() === label,
        ) as HTMLButtonElement,
    };
  }

  it('annonce en toutes lettres le niveau et les onglets de chacun', () => {
    const headings = Array.from(render().root.querySelectorAll('.allowed-heading')).map((item) =>
      item.textContent?.trim(),
    );

    expect(headings[0]).toContain('actif, administrateur général');
    expect(headings[1]).toContain('actif, accès limité : Carte');
  });

  it('crée un administrateur limité aux onglets cochés', () => {
    const { root, choice, update } = render();
    const form = root.querySelector('form') as HTMLFormElement;
    const email = root.querySelector('#administrator-email') as HTMLInputElement;
    email.value = 'nouveau@example.test';
    email.dispatchEvent(new Event('input'));
    choice(form, 'Médias').click();
    choice(form, 'Quêtes').click();
    update();
    form.dispatchEvent(new Event('submit'));
    update();

    expect(payloads).toEqual([
      {
        email: 'nouveau@example.test',
        label: null,
        general: false,
        sections: ['NOTEBOOK', 'MEDIA'],
      },
    ]);
    expect(choice(form, 'Médias').checked).toBe(false);
  });

  it('refuse un accès limité sans onglet et le signale près des cases', () => {
    const { root, update } = render();
    const form = root.querySelector('form') as HTMLFormElement;
    const email = root.querySelector('#administrator-email') as HTMLInputElement;
    email.value = 'nouveau@example.test';
    email.dispatchEvent(new Event('input'));
    form.dispatchEvent(new Event('submit'));
    update();

    expect(payloads).toEqual([]);
    expect(root.querySelector('#administrator-create-sections-error')?.textContent).toContain(
      'Cochez au moins un onglet',
    );
    expect(root.querySelector('#administrators-error-summary')).not.toBeNull();
  });

  it('n’envoie aucun onglet avec un passage en administrateur général', () => {
    const { root, choice, button, update } = render();
    const item = root.querySelectorAll('.allowed-list > li')[1];
    choice(item, 'Administrateur général').click();
    update();
    expect(item.querySelectorAll('input[type="checkbox"]').length).toBe(0);
    button('Enregistrer les modifications de limite@example.test').click();

    expect(payloads).toEqual([
      {
        id: 'admin-2',
        label: null,
        active: true,
        general: true,
        sections: [],
        expectedUpdatedAt: LIMITED_ADMINISTRATOR.updatedAt,
      },
    ]);
  });

  it('garde les droits enregistrés lors d’une désactivation', () => {
    const { root, choice, button } = render();
    choice(root.querySelectorAll('.allowed-list > li')[1], 'Audit').click();
    button('Désactiver limite@example.test').click();

    expect(payloads).toEqual([
      {
        id: 'admin-2',
        label: null,
        active: false,
        general: false,
        sections: ['MAP'],
        expectedUpdatedAt: LIMITED_ADMINISTRATOR.updatedAt,
      },
    ]);
  });
});
