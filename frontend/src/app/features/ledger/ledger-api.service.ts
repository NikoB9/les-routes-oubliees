import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { LedgerSummary } from './ledger-api.models';

/** Volontairement sans repli hors ligne : les comptes ne sont jamais conservés sur l'appareil. */
@Injectable({ providedIn: 'root' })
export class LedgerApiService {
  private readonly http = inject(HttpClient);

  getSummary() {
    return this.http.get<LedgerSummary>('/api/ledger/summary');
  }
}
