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

/** Remboursement déclaré par son débiteur, sans effet sur les soldes avant validation. */
export interface LedgerRepayment extends LedgerTransfer {
  id: string;
  declaredOn: string;
}

export interface LedgerSummary {
  /** Participant de la personne connectée, `null` pour un invité. */
  viewerParticipantId: string | null;
  totalCents: number;
  balances: LedgerBalance[];
  transfers: LedgerTransfer[];
  pendingRepayments: LedgerRepayment[];
}

/** Il y a au plus une déclaration en attente entre deux mêmes personnes. */
export function pendingRepaymentFor(
  { from, to }: LedgerTransfer,
  pendingRepayments: readonly LedgerRepayment[],
): LedgerRepayment | null {
  return (
    pendingRepayments.find(
      (repayment) =>
        repayment.from.participantId === from.participantId &&
        repayment.to.participantId === to.participantId,
    ) ?? null
  );
}
