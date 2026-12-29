package fr.lesroutesoubliees.routesoubliees.ledger;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;

/**
 * Calculs du carnet de comptes, en centimes entiers.
 *
 * <p>Fonctions pures. L'arithmetique est verifiee : un depassement echoue au lieu de produire
 * un solde faux.
 */
final class LedgerCalculator {

	private LedgerCalculator() {
	}

	record Balance(UUID participantId, long paidCents, long owedCents, long balanceCents) {
	}

	record Transfer(UUID from, UUID to, long amountCents) {
	}

	/**
	 * Repartit un montant selon des poids strictement positifs, au plus fort reste.
	 *
	 * <p>A reste egal, les premiers de la liste recoivent le centime. La somme rendue vaut
	 * toujours exactement le montant.
	 */
	static List<Long> split(long amountCents, List<Integer> weights) {
		var totalWeight = weights.stream().mapToLong(Integer::longValue).sum();
		var owed = new long[weights.size()];
		var remainders = new long[weights.size()];
		var undistributed = amountCents;
		for (var index = 0; index < owed.length; index++) {
			var weighted = Math.multiplyExact(amountCents, weights.get(index).longValue());
			owed[index] = weighted / totalWeight;
			remainders[index] = weighted % totalWeight;
			undistributed -= owed[index];
		}
		IntStream.range(0, owed.length)
			.boxed()
			.sorted(Comparator.comparingLong((Integer index) -> remainders[index]).reversed())
			.limit(undistributed)
			.forEach((index) -> owed[index]++);
		return IntStream.range(0, owed.length).mapToObj((index) -> owed[index]).toList();
	}

	/** Soldes des seuls participants presents dans une depense ou un remboursement. */
	static List<Balance> balances(LedgerBook book) {
		var tallies = new HashMap<UUID, Tally>();
		for (var expense : book.expenses()) {
			var payer = tally(tallies, expense.paidBy());
			payer.paid = Math.addExact(payer.paid, expense.amountCents());
			for (var split : expense.splits()) {
				var beneficiary = tally(tallies, split.participantId());
				beneficiary.owed = Math.addExact(beneficiary.owed, split.owedCents());
			}
		}
		for (var settlement : book.settlements()) {
			var from = tally(tallies, settlement.from());
			from.settled = Math.addExact(from.settled, settlement.amountCents());
			var to = tally(tallies, settlement.to());
			to.settled = Math.subtractExact(to.settled, settlement.amountCents());
		}
		return book.participants().stream()
			.map(LedgerParticipant::id)
			.filter(tallies::containsKey)
			.map((id) -> tallies.get(id).toBalance(id))
			.toList();
	}

	/**
	 * Transferts qui ramenent tous les soldes a zero : le plus gros debiteur paie le plus gros
	 * creancier. Chaque transfert solde au moins une personne et le dernier en solde deux, d'ou
	 * au plus {@code n - 1} transferts.
	 */
	static List<Transfer> transfers(List<Balance> balances) {
		var transfers = new ArrayList<Transfer>();
		var remaining = balances.stream().mapToLong(Balance::balanceCents).toArray();
		while (true) {
			var debtor = 0;
			var creditor = 0;
			for (var index = 1; index < remaining.length; index++) {
				debtor = remaining[index] < remaining[debtor] ? index : debtor;
				creditor = remaining[index] > remaining[creditor] ? index : creditor;
			}
			if (remaining.length == 0 || remaining[debtor] >= 0 || remaining[creditor] <= 0) {
				return List.copyOf(transfers);
			}
			var amount = Math.min(-remaining[debtor], remaining[creditor]);
			remaining[debtor] += amount;
			remaining[creditor] -= amount;
			transfers.add(new Transfer(
				balances.get(debtor).participantId(), balances.get(creditor).participantId(), amount));
		}
	}

	private static Tally tally(Map<UUID, Tally> tallies, UUID participantId) {
		return tallies.computeIfAbsent(participantId, (id) -> new Tally());
	}

	private static final class Tally {

		private long paid;
		private long owed;
		private long settled;

		private Balance toBalance(UUID participantId) {
			return new Balance(participantId, paid, owed,
				Math.addExact(Math.subtractExact(paid, owed), settled));
		}
	}
}
