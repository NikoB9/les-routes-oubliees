package fr.lesroutesoubliees.routesoubliees.ledger;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

/**
 * Contenu integral du carnet de comptes.
 *
 * <p>L'ordre de {@code participants} fait foi : il departage les centimes et les transferts.
 */
record LedgerBook(List<LedgerParticipant> participants, List<Expense> expenses, List<Settlement> settlements) {

	record Expense(
		UUID id,
		String label,
		long amountCents,
		UUID paidBy,
		LocalDate spentOn,
		LedgerSplitMode splitMode,
		List<Split> splits,
		OffsetDateTime updatedAt
	) {
	}

	/** {@code shares} n'est renseigne qu'en repartition par parts. */
	record Split(UUID participantId, Integer shares, long owedCents) {
	}

	record Settlement(UUID id, UUID from, UUID to, long amountCents, LocalDate settledOn) {
	}
}
