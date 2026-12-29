import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { LedgerSummary } from '../ledger-api.models';
import { LedgerPage } from './ledger-page';

const MAELIS = { participantId: 'p-1', name: 'Maelis' };
const SORNE = { participantId: 'p-2', name: 'Sorne' };
const EDDA = { participantId: 'p-3', name: 'Edda' };

const SUMMARY: LedgerSummary = {
  viewerParticipantId: null,
  totalCents: 3750,
  balances: [
    { ...MAELIS, paidCents: 3750, owedCents: 2500, balanceCents: 1250 },
    { ...SORNE, paidCents: 0, owedCents: 1250, balanceCents: -1250 },
    { ...EDDA, paidCents: 0, owedCents: 0, balanceCents: 0 },
  ],
  transfers: [{ from: SORNE, to: MAELIS, amountCents: 1250 }],
  pendingRepayments: [],
};

describe('LedgerPage', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LedgerPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  function render() {
    const fixture = TestBed.createComponent(LedgerPage);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    return {
      root,
      text: () => (root.textContent ?? '').replace(/\s+/g, ' ').trim(),
      respond: (summary: LedgerSummary) => {
        http.expectOne('/api/ledger/summary').flush(summary);
        fixture.detectChanges();
      },
      fail: (status: number) => {
        const request = http.expectOne('/api/ledger/summary');
        if (status === 0) {
          request.error(new ProgressEvent('error'));
        } else {
          request.flush({ detail: 'secret' }, { status, statusText: 'Error' });
        }
        fixture.detectChanges();
      },
      update: () => fixture.detectChanges(),
    };
  }

  it('annonce les remboursements avant le tableau des soldes', () => {
    const page = render();
    expect(page.text()).toContain('Chargement des comptes');
    page.respond(SUMMARY);

    expect(page.text()).toContain('Sorne doit 12,50 € à Maelis');
    const headings = Array.from(page.root.querySelectorAll('h2')).map((item) => item.textContent);
    expect(headings).toEqual(['Remboursements à faire', 'Soldes']);
  });

  it('dit chaque solde en toutes lettres dans un tableau légendé', () => {
    const page = render();
    page.respond(SUMMARY);
    const table = page.root.querySelector('table') as HTMLTableElement;
    const balances = Array.from(table.querySelectorAll('tbody tr')).map((row) => [
      row.querySelector('th[scope="row"]')?.textContent,
      row.querySelector('td:last-child')?.textContent?.replace(/\s+/g, ' ').trim(),
    ]);

    expect(table.caption?.textContent).toContain('Solde de chaque participant');
    expect(table.querySelectorAll('thead th[scope="col"]').length).toBe(4);
    expect(balances).toEqual([
      ['Maelis', 'à recevoir 12,50 €'],
      ['Sorne', 'doit 12,50 €'],
      ['Edda', 'à jour'],
    ]);
  });

  it('distingue des comptes vides de comptes réglés', () => {
    const empty = render();
    empty.respond({ ...SUMMARY, totalCents: 0, balances: [], transfers: [] });
    expect(empty.text()).toContain('Aucune dépense');
    expect(empty.root.querySelector('table')).toBeNull();

    const settled = render();
    settled.respond({ ...SUMMARY, transfers: [] });
    expect(settled.text()).toContain('Tout est réglé');
    expect(settled.root.querySelector('table')).not.toBeNull();
  });

  it('explique l’absence de copie hors ligne et permet de réessayer', () => {
    const page = render();
    page.fail(0);
    expect(page.root.querySelector('[role="alert"]')?.textContent).toContain('hors ligne');

    page.root.querySelector('button')?.click();
    page.update();
    page.respond(SUMMARY);
    expect(page.root.querySelector('[role="alert"]')).toBeNull();
    expect(page.text()).toContain('Sorne doit');
  });

  it('présente une erreur serveur sans en révéler le détail', () => {
    const page = render();
    page.fail(500);

    expect(page.root.querySelector('[role="alert"]')?.textContent).toContain('Impossible de charger');
    expect(page.text()).not.toContain('secret');
  });

  const DECLARED: LedgerSummary = {
    ...SUMMARY,
    viewerParticipantId: 'p-2',
    pendingRepayments: [
      { id: 'r-1', from: SORNE, to: MAELIS, amountCents: 1250, declaredOn: '2026-12-30' },
    ],
  };

  it('ne propose de signaler un remboursement qu’au débiteur', () => {
    for (const viewerParticipantId of [null, 'p-1', 'p-3']) {
      const page = render();
      page.respond({ ...SUMMARY, viewerParticipantId });
      expect(page.root.querySelector('button')).toBeNull();
    }
    const debtor = render();
    debtor.respond({ ...SUMMARY, viewerParticipantId: 'p-2' });
    expect(debtor.root.querySelector('button')?.textContent?.trim()).toBe("J'ai remboursé Maelis");
  });

  it('signale le remboursement une seule fois et garde la dette affichée', () => {
    const page = render();
    document.body.append(page.root);
    page.respond({ ...SUMMARY, viewerParticipantId: 'p-2' });
    const button = page.root.querySelector('button') as HTMLButtonElement;
    button.click();
    button.click();
    const request = http.expectOne('/api/ledger/repayments');
    expect(request.request.body).toEqual({ to: 'p-1', amountCents: 1250 });
    request.flush(DECLARED);
    page.update();

    expect(page.text()).toContain('Sorne doit 12,50 € à Maelis');
    expect(page.text()).toContain('signalé, en attente de validation');
    expect(page.root.querySelector('button')).toBeNull();
    const status = page.root.querySelector('[role="status"]');
    expect(status?.textContent).toContain('quand un administrateur l’aura validé');
    expect(document.activeElement).toBe(status);
    page.root.remove();
  });

  it('relit les comptes quand le remboursement n’est plus à faire', () => {
    const page = render();
    page.respond({ ...SUMMARY, viewerParticipantId: 'p-2' });
    page.root.querySelector('button')?.click();
    http
      .expectOne('/api/ledger/repayments')
      .flush({ detail: 'x' }, { status: 409, statusText: 'Conflict' });
    page.respond(DECLARED);

    expect(page.text()).toContain('Voici les comptes à jour');
    expect(page.text()).toContain('en attente de validation');
  });

  it('laisse réessayer après une coupure', () => {
    const page = render();
    page.respond({ ...SUMMARY, viewerParticipantId: 'p-2' });
    page.root.querySelector('button')?.click();
    http.expectOne('/api/ledger/repayments').error(new ProgressEvent('error'));
    page.update();

    expect(page.text()).toContain('Réessayez');
    expect(page.root.querySelector('button')?.disabled).toBe(false);
  });

  it('n’ouvre jamais la base locale de l’appareil', () => {
    const open = vi.fn();
    vi.stubGlobal('indexedDB', { open });
    const page = render();
    page.respond(SUMMARY);

    expect(open).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
