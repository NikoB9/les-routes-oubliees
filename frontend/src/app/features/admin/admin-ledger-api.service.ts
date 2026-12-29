import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import {
  AdminLedger,
  AdminLedgerExpenseUpsert,
  AdminLedgerSettlementCreate,
} from './admin-ledger-api.models';

const LEDGER_URL = '/api/admin/ledger';

/** Chaque écriture renvoie les comptes complets : l'écran n'a jamais à les recalculer. */
@Injectable({ providedIn: 'root' })
export class AdminLedgerApiService {
  private readonly http = inject(HttpClient);

  getLedger() {
    return this.http.get<AdminLedger>(LEDGER_URL);
  }

  createExpense(payload: AdminLedgerExpenseUpsert) {
    return this.http.post<AdminLedger>(`${LEDGER_URL}/expenses`, payload);
  }

  updateExpense(id: string, payload: AdminLedgerExpenseUpsert) {
    return this.http.put<AdminLedger>(`${LEDGER_URL}/expenses/${encodeURIComponent(id)}`, payload);
  }

  deleteExpense(id: string) {
    return this.http.delete<AdminLedger>(`${LEDGER_URL}/expenses/${encodeURIComponent(id)}`);
  }

  createSettlement(payload: AdminLedgerSettlementCreate) {
    return this.http.post<AdminLedger>(`${LEDGER_URL}/settlements`, payload);
  }

  deleteSettlement(id: string) {
    return this.http.delete<AdminLedger>(`${LEDGER_URL}/settlements/${encodeURIComponent(id)}`);
  }

  createParticipant(name: string) {
    return this.http.post<AdminLedger>(`${LEDGER_URL}/participants`, { name });
  }

  renameParticipant(id: string, name: string) {
    return this.http.put<AdminLedger>(`${LEDGER_URL}/participants/${encodeURIComponent(id)}`, {
      name,
    });
  }

  deleteParticipant(id: string) {
    return this.http.delete<AdminLedger>(`${LEDGER_URL}/participants/${encodeURIComponent(id)}`);
  }
}
