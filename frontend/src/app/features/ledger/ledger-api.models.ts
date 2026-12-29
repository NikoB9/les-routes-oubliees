export interface LedgerPerson {
  participantId: string;
  name: string;
}

/** Solde positif : la Compagnie lui doit. Négatif : il ou elle doit à la Compagnie. */
export interface LedgerBalance extends LedgerPerson {
  paidCents: number;
  owedCents: number;
  balanceCents: number;
}

export interface LedgerTransfer {
  from: LedgerPerson;
  to: LedgerPerson;
  amountCents: number;
}

export interface LedgerSummary {
  totalCents: number;
  balances: LedgerBalance[];
  transfers: LedgerTransfer[];
}
