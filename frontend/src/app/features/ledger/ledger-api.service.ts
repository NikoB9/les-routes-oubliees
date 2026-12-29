import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { LedgerSummary, LedgerTransfer } from './ledger-api.models';

/** Volontairement sans repli hors ligne : les comptes ne sont jamais conservés sur l'appareil. */
@Injectable({ providedIn: 'root' })
export class LedgerApiService {
  private readonly http = inject(HttpClient);

  /** Le débiteur est déduit par le backend de la personne connectée. */
  declareRepayment({ to, amountCents }: LedgerTransfer) {
    return this.http.post<LedgerSummary>('/api/ledger/repayments', {
      to: to.participantId,
      amountCents,
    });
  }

  getSummary() {
    return this.http.get<LedgerSummary>('/api/ledger/summary');
  }
}
