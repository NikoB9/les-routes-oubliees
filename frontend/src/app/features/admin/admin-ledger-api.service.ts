import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import {
  AdminLedger,
  AdminLedgerExpense,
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

  /** Refusé si la dépense a changé depuis `read`, la version affichée. */
  updateExpense(read: AdminLedgerExpense, expense: AdminLedgerExpenseUpsert) {
    return this.http.put<AdminLedger>(`${LEDGER_URL}/expenses/${encodeURIComponent(read.id)}`, {
      expectedUpdatedAt: read.updatedAt,
      expense,
    });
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

  acceptRepayment(id: string) {
    return this.http.post<AdminLedger>(
      `${LEDGER_URL}/repayments/${encodeURIComponent(id)}/acceptance`,
      null,
    );
  }

  rejectRepayment(id: string) {
    return this.http.delete<AdminLedger>(`${LEDGER_URL}/repayments/${encodeURIComponent(id)}`);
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
