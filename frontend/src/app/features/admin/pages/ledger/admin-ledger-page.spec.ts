import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AdminLedger } from '../../admin-ledger-api.models';
import { AdminLedgerPage } from './admin-ledger-page';

const MAELIS = { participantId: 'p-1', name: 'Maelis' };
const SORNE = { participantId: 'p-2', name: 'Sorne' };
const ODILE = { participantId: 'p-3', name: 'Odile' };

const LEDGER: AdminLedger = {
  totalCents: 3000,
  balances: [
    { ...MAELIS, paidCents: 3000, owedCents: 1000, balanceCents: 2000 },
    { ...SORNE, paidCents: 0, owedCents: 2000, balanceCents: -2000 },
  ],
  transfers: [{ from: SORNE, to: MAELIS, amountCents: 2000 }],
  pendingRepayments: [],
  participants: [
    { id: 'p-1', name: 'Maelis', adventurerId: 'a-1', hidden: false, removable: false },
    { id: 'p-2', name: 'Sorne', adventurerId: 'a-2', hidden: false, removable: false },
    { id: 'p-3', name: 'Odile', adventurerId: null, hidden: false, removable: true },
  ],
  expenses: [
    {
      id: 'e-1',
      label: 'Auberge',
      amountCents: 3000,
      paidBy: MAELIS,
      spentOn: '2026-12-20',
      splitMode: 'SHARES',
      splits: [
        { ...MAELIS, shares: 1, owedCents: 1000 },
        { ...SORNE, shares: 2, owedCents: 2000 },
      ],
      updatedAt: '2026-12-20T10:00:00.123456Z',
    },
  ],
  settlements: [
    { id: 's-1', from: ODILE, to: SORNE, amountCents: 500, settledOn: '2026-12-22' },
  ],
};
const SETTLED: AdminLedger = { ...LEDGER, transfers: [] };
const URL = '/api/admin/ledger';

describe('AdminLedgerPage', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AdminLedgerPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function open(ledger: AdminLedger = LEDGER) {
    const fixture = TestBed.createComponent(AdminLedgerPage);
    const root = fixture.nativeElement as HTMLElement;
    document.body.append(root);
    fixture.detectChanges();
    const dialog = root.querySelector('dialog') as HTMLDialogElement;
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => dialog.removeAttribute('open');
    http.expectOne(URL).flush(ledger);
    fixture.detectChanges();

    const name = (element: Element) =>
      (element.getAttribute('aria-label') ?? element.textContent ?? '').replace(/\s+/g, ' ').trim();
    const button = (label: string) => {
      const found = Array.from(root.querySelectorAll('button')).find((item) => name(item) === label);
      if (!found) {
        throw new Error(`Bouton introuvable : ${label}`);
      }
      return found;
    };
    return {
      root,
      button,
      update: () => fixture.detectChanges(),
      click: (label: string) => {
        button(label).click();
        fixture.detectChanges();
      },
      confirm: () => {
        dialog.querySelector<HTMLButtonElement>('.danger')?.click();
        fixture.detectChanges();
      },
      fill: (selector: string, value: string) => {
        const field = root.querySelector(selector) as HTMLInputElement | HTMLSelectElement;
        field.value = value;
        field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? 'change' : 'input'));
        fixture.detectChanges();
      },
      choose: (label: string) => {
        const input = Array.from(root.querySelectorAll('label'))
          .find((item) => name(item).startsWith(label))
          ?.querySelector('input') as HTMLInputElement;
        input.click();
        fixture.detectChanges();
        return input;
      },
      text: () => (root.textContent ?? '').replace(/\s+/g, ' '),
      dialogText: () => (dialog.textContent ?? '').replace(/\s+/g, ' '),
    };
  }

  const SETTLE = 'Marquer comme remboursé : Sorne doit 20,00 € à Maelis';

  const DECLARED: AdminLedger = {
    ...LEDGER,
    pendingRepayments: [
      { id: 'r-1', from: SORNE, to: MAELIS, amountCents: 2000, declaredOn: '2026-12-30' },
    ],
  };

  it('valide un remboursement signalé après confirmation', () => {
    const page = open(DECLARED);
    expect(() => page.button(SETTLE)).toThrow();
    expect(page.text()).not.toContain('À vérifier');

    page.click('Valider : Sorne a versé 20,00 € à Maelis');
    expect(page.dialogText()).toContain('Sorne a versé 20,00 € à Maelis');
    http.expectNone(`${URL}/repayments/r-1/acceptance`);
    page.confirm();
    http.expectOne({ url: `${URL}/repayments/r-1/acceptance`, method: 'POST' }).flush(SETTLED);
    page.update();

    expect(page.text()).toContain('Remboursement de Sorne à Maelis validé.');
    expect(page.text()).toContain('Aucun remboursement signalé.');
  });

  it('refuse un remboursement signalé et rend la saisie possible', () => {
    const page = open(DECLARED);
    page.click('Refuser : Sorne a versé 20,00 € à Maelis');
    page.confirm();
    http.expectOne({ url: `${URL}/repayments/r-1`, method: 'DELETE' }).flush(LEDGER);
    page.update();

    expect(page.text()).toContain('Déclaration de Sorne refusée.');
    expect(page.button(SETTLE).disabled).toBe(false);
  });

  it('prévient quand les comptes ont changé depuis la déclaration', () => {
    const page = open({
      ...DECLARED,
      transfers: [{ from: SORNE, to: MAELIS, amountCents: 1500 }],
    });
    expect(page.text()).toContain('À vérifier');
  });

  it("ne coche pas d'office un aventurier à la fiche masquée", () => {
    const page = open({
      ...LEDGER,
      participants: [
        ...LEDGER.participants,
        { id: 'p-9', name: 'Inconnue', adventurerId: 'a-9', hidden: true, removable: false },
      ],
    });
    const people = Array.from(page.root.querySelectorAll('.people li')).map((item) => ({
      name: item.textContent?.trim().replace(/\s+/g, ' '),
      checked: item.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked,
    }));

    expect(people).toEqual([
      { name: 'Maelis', checked: true },
      { name: 'Sorne', checked: true },
      { name: 'Odile', checked: true },
      { name: 'Inconnue (fiche masquée)', checked: false },
    ]);
    expect(page.text()).toContain('rend son nom visible de toute la Compagnie');
  });

  it('inscrit un transfert proposé une seule fois, après confirmation', () => {
    const page = open();
    page.click(SETTLE);
    expect(page.dialogText()).toContain('20,00 €, versé par Sorne à Maelis');
    http.expectNone(`${URL}/settlements`);

    page.confirm();
    expect(page.button(SETTLE).disabled).toBe(true);
    page.button(SETTLE).click();
    page.confirm();
    http.expectOne(URL).flush(LEDGER);

    const request = http.expectOne(`${URL}/settlements`);
    expect(request.request.body).toEqual({
      from: 'p-2',
      to: 'p-1',
      amountCents: 2000,
      settledOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
    request.flush(SETTLED);
    page.update();

    expect(page.text()).toContain('Tout est réglé');
    expect(document.activeElement?.textContent).toContain('Remboursement de Sorne à Maelis inscrit');
  });

  it('n’inscrit rien quand un autre administrateur a déjà noté le remboursement', () => {
    const page = open();
    page.click(SETTLE);
    page.confirm();
    http.expectOne(URL).flush(SETTLED);
    page.update();

    http.expectNone(`${URL}/settlements`);
    expect(page.text()).toContain('Tout est réglé');
    expect(document.activeElement?.textContent).toContain('Rien n’a été inscrit');
    expect(page.button('Ajouter la dépense').disabled).toBe(false);
  });

  it('relit les comptes quand l’issue d’un remboursement est inconnue', () => {
    const page = open();
    page.click(SETTLE);
    page.confirm();
    http.expectOne(URL).flush(LEDGER);
    http.expectOne(`${URL}/settlements`).error(new ProgressEvent('timeout'));
    page.update();
    expect(page.button(SETTLE).disabled).toBe(true);

    http.expectOne(URL).flush(SETTLED);
    page.update();

    expect(page.text()).toContain('Tout est réglé');
    expect(document.activeElement?.textContent).toContain('vérifiez si l’opération y figure');
  });

  it('bloque toute écriture tant que les comptes n’ont pas pu être relus', () => {
    const page = open();
    page.click(SETTLE);
    page.confirm();
    http.expectOne(URL).flush(LEDGER);
    http.expectOne(`${URL}/settlements`).flush({}, { status: 502, statusText: 'Bad Gateway' });
    http.expectOne(URL).error(new ProgressEvent('error'));
    page.update();

    expect(page.button(SETTLE).disabled).toBe(true);
    expect(page.button('Ajouter la dépense').disabled).toBe(true);

    page.click('Relire les comptes');
    http.expectOne(URL).flush(LEDGER);
    page.update();
    expect(page.button(SETTLE).disabled).toBe(false);
  });

  it('relaie le motif d’un refus sans relire les comptes', () => {
    const page = open();
    page.click('Supprimer Odile');
    page.confirm();
    http
      .expectOne(`${URL}/participants/p-3`)
      .flush({ detail: 'Ce participant figure dans les comptes.' }, { status: 409, statusText: 'Conflict' });
    page.update();

    expect(document.activeElement?.getAttribute('role')).toBe('alert');
    expect(document.activeElement?.textContent).toContain('figure dans les comptes');
  });

  it('crée une dépense égale pour toutes les personnes cochées', () => {
    const page = open();
    page.fill('#ledger-expense-label', 'Provisions');
    page.fill('#ledger-expense-amount', '10');
    page.fill('#ledger-expense-payer', 'p-3');
    page.fill('#ledger-expense-date', '2026-12-24');
    page.choose('Sorne');
    expect(page.root.querySelector('.people')?.textContent?.replace(/\s+/g, ' ')).toContain('5,00 €');
    page.click('Ajouter la dépense');

    const request = http.expectOne(`${URL}/expenses`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      label: 'Provisions',
      amountCents: 1000,
      paidBy: 'p-3',
      spentOn: '2026-12-24',
      splitMode: 'EQUAL',
      splits: [
        { participantId: 'p-1', shares: null, amountCents: null },
        { participantId: 'p-3', shares: null, amountCents: null },
      ],
    });
    request.flush(LEDGER);
    page.update();

    expect((page.root.querySelector('#ledger-expense-label') as HTMLInputElement).value).toBe('');
    expect(document.activeElement?.textContent).toContain('« Provisions » enregistrée');
  });

  it('suit le reste à répartir et signale chaque champ en défaut', () => {
    const page = open();
    page.fill('#ledger-expense-amount', '30,00');
    page.choose('Montants exacts');
    page.fill('[aria-label^="Montant dû par Maelis"]', '12,50');
    expect(page.text()).toContain('Reste à répartir : 17,50 €');
    page.fill('[aria-label^="Montant dû par Sorne"]', '20');
    expect(page.text()).toContain('Dépassement : 2,50 € de trop');

    page.click('Ajouter la dépense');
    expect(document.activeElement?.textContent).toContain('contient des erreurs');
    const invalid = Array.from(page.root.querySelectorAll('[aria-invalid="true"]'));
    expect(invalid.map((field) => field.id || field.getAttribute('aria-label'))).toEqual([
      'ledger-expense-label',
      'ledger-expense-payer',
      'Montant dû par Odile, en euros',
    ]);
    expect((page.root.querySelector('#ledger-expense-amount') as HTMLInputElement).value).toBe('30,00');
  });

  it('reprend une dépense existante, puis enregistre ses nouvelles parts', () => {
    const page = open();
    page.click('Modifier la dépense Auberge');
    expect(document.activeElement?.id).toBe('ledger-expense-label');
    expect((page.root.querySelector('#ledger-expense-amount') as HTMLInputElement).value).toBe('30,00');
    expect(page.root.querySelector('[aria-label="Parts de Odile"]')).toBeNull();

    page.fill('[aria-label="Parts de Sorne"]', '3');
    page.click('Enregistrer les modifications');

    const request = http.expectOne(`${URL}/expenses/e-1`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body.expectedUpdatedAt).toBe('2026-12-20T10:00:00.123456Z');
    expect(request.request.body.expense.splits).toEqual([
      { participantId: 'p-1', shares: 1, amountCents: null },
      { participantId: 'p-2', shares: 3, amountCents: null },
    ]);
    request.flush(LEDGER);
    page.update();
    expect(page.button('Ajouter la dépense')).toBeTruthy();
  });

  it('garde la saisie en cours quand un participant s’ajoute, sans le cocher', () => {
    const page = open();
    page.fill('#ledger-expense-label', 'Provisions');
    page.fill('#ledger-participant-name', ' Le cocher ');
    page.click('Ajouter le participant');
    const request = http.expectOne(`${URL}/participants`);
    expect(request.request.body).toEqual({ name: 'Le cocher' });
    request.flush({
      ...LEDGER,
      participants: [
        ...LEDGER.participants,
        { id: 'p-4', name: 'Le cocher', adventurerId: null, hidden: false, removable: true },
      ],
    });
    page.update();

    expect((page.root.querySelector('#ledger-expense-label') as HTMLInputElement).value).toBe('Provisions');
    const boxes = Array.from(
      page.root.querySelectorAll<HTMLInputElement>('.people input[type="checkbox"]'),
    );
    expect(boxes.map((box) => box.checked)).toEqual([true, true, true, false]);
  });

  it('inscrit un remboursement libre et supprime un remboursement après confirmation', () => {
    const page = open();
    page.fill('#ledger-settlement-from', 'p-2');
    page.fill('#ledger-settlement-to', 'p-3');
    page.fill('#ledger-settlement-amount', '7,5');
    page.fill('#ledger-settlement-date', '2026-12-23');
    page.click('Inscrire le remboursement');
    const creation = http.expectOne(`${URL}/settlements`);
    expect(creation.request.body).toEqual({
      from: 'p-2',
      to: 'p-3',
      amountCents: 750,
      settledOn: '2026-12-23',
    });
    creation.flush(LEDGER);
    page.update();

    page.click('Supprimer le remboursement de 5,00 € versé par Odile à Sorne');
    page.confirm();
    const deletion = http.expectOne(`${URL}/settlements/s-1`);
    expect(deletion.request.method).toBe('DELETE');
    deletion.flush({ ...LEDGER, settlements: [] });
    page.update();
    expect(page.text()).toContain('Aucun remboursement inscrit');
  });

  it('ne propose ni renommage ni suppression pour un aventurier', () => {
    const labels = Array.from(open().root.querySelectorAll('button')).map((item) => item.textContent?.trim());

    expect(labels).toContain('Renommer Odile');
    expect(labels).not.toContain('Renommer Maelis');
    expect(labels).not.toContain('Supprimer Maelis');
  });

  it('présente une erreur de chargement et permet de réessayer', () => {
    const fixture = TestBed.createComponent(AdminLedgerPage);
    fixture.detectChanges();
    http.expectOne(URL).flush({ detail: 'secret' }, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Impossible de charger les comptes');
    expect(root.textContent).not.toContain('secret');

    root.querySelector<HTMLButtonElement>('button.start')?.click();
    http.expectOne(URL).flush(LEDGER);
    fixture.detectChanges();
    expect(root.querySelector('table')).not.toBeNull();
  });
});
