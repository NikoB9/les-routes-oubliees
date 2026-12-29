package fr.lesroutesoubliees.routesoubliees.ledger;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

record LedgerPerson(UUID participantId, String name) {
}

record LedgerBalance(UUID participantId, String name, long paidCents, long owedCents, long balanceCents) {
}

record LedgerTransfer(LedgerPerson from, LedgerPerson to, long amountCents) {
}

/** Remboursement declare par son debiteur, sans effet sur les soldes avant validation. */
record LedgerRepaymentResponse(UUID id, LedgerPerson from, LedgerPerson to, long amountCents, LocalDate declaredOn) {
}

/**
 * Synthese visible de toute personne connectee : ni libelle de depense, ni email.
 *
 * <p>{@code viewerParticipantId} : participant de l'aventurier connecte, nul pour un invite.
 */
record LedgerSummaryResponse(
	UUID viewerParticipantId,
	long totalCents,
	List<LedgerBalance> balances,
	List<LedgerTransfer> transfers,
	List<LedgerRepaymentResponse> pendingRepayments
) {
}

/** {@code hidden} : aventurier a la fiche masquee, dont le nom devient public s'il entre dans les comptes. */
record LedgerParticipant(UUID id, String name, UUID adventurerId, boolean hidden, boolean removable) {
}

record LedgerExpenseSplitResponse(UUID participantId, String name, Integer shares, long owedCents) {
}

record LedgerExpenseResponse(
	UUID id,
	String label,
	long amountCents,
	LedgerPerson paidBy,
	LocalDate spentOn,
	LedgerSplitMode splitMode,
	List<LedgerExpenseSplitResponse> splits,
	OffsetDateTime updatedAt
) {
}

record LedgerSettlementResponse(
	UUID id,
	LedgerPerson from,
	LedgerPerson to,
	long amountCents,
	LocalDate settledOn
) {
}

record AdminLedgerResponse(
	long totalCents,
	List<LedgerBalance> balances,
	List<LedgerTransfer> transfers,
	List<LedgerRepaymentResponse> pendingRepayments,
	List<LedgerParticipant> participants,
	List<LedgerExpenseResponse> expenses,
	List<LedgerSettlementResponse> settlements
) {
}
