import { LedgerPerson, LedgerSummary } from '../ledger/ledger-api.models';

export type LedgerSplitMode = 'EQUAL' | 'SHARES' | 'AMOUNTS';

export interface AdminLedgerParticipant {
  id: string;
  name: string;
  /** `null` : participant externe, ajouté à la main et sans fiche d'aventurier. */
  adventurerId: string | null;
  /** Fiche d'aventurier masquée : entrer dans les comptes rend son nom visible de tous. */
  hidden: boolean;
  removable: boolean;
}

export interface AdminLedgerSplit extends LedgerPerson {
  shares: number | null;
  owedCents: number;
}

export interface AdminLedgerExpense {
  id: string;
  label: string;
  amountCents: number;
  paidBy: LedgerPerson;
  spentOn: string;
  splitMode: LedgerSplitMode;
  splits: AdminLedgerSplit[];
  /** Version lue, à renvoyer telle quelle pour modifier la dépense. */
  updatedAt: string;
}

export interface AdminLedgerSettlement {
  id: string;
  from: LedgerPerson;
  to: LedgerPerson;
  amountCents: number;
  settledOn: string;
}

export interface AdminLedger extends Omit<LedgerSummary, 'viewerParticipantId'> {
  participants: AdminLedgerParticipant[];
  expenses: AdminLedgerExpense[];
  settlements: AdminLedgerSettlement[];
}

export interface AdminLedgerExpenseUpsert {
  label: string;
  amountCents: number;
  paidBy: string;
  spentOn: string;
  splitMode: LedgerSplitMode;
  /** `shares` en parts seulement, `amountCents` en montants seulement, `null` sinon. */
  splits: { participantId: string; shares: number | null; amountCents: number | null }[];
}

export interface AdminLedgerSettlementCreate {
  from: string;
  to: string;
  amountCents: number;
  settledOn: string;
}
