package fr.lesroutesoubliees.routesoubliees.ledger;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Random;
import java.util.UUID;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;

import fr.lesroutesoubliees.routesoubliees.ledger.LedgerBook.Expense;
import fr.lesroutesoubliees.routesoubliees.ledger.LedgerBook.Settlement;
import fr.lesroutesoubliees.routesoubliees.ledger.LedgerBook.Split;
import fr.lesroutesoubliees.routesoubliees.ledger.LedgerCalculator.Balance;
import fr.lesroutesoubliees.routesoubliees.ledger.LedgerCalculator.Transfer;

class LedgerCalculatorTests {

	private static final long SEED = 20261229L;
	private static final LocalDate DAY = LocalDate.of(2026, 12, 29);

	private static final UUID ALINE = new UUID(0, 1);
	private static final UUID MALO = new UUID(0, 2);
	private static final UUID NOE = new UUID(0, 3);
	private static final UUID ZOE = new UUID(0, 4);

	@Test
	void givesTheLeftoverCentsToTheFirstParticipantsWhenRemaindersAreEqual() {
		assertThat(LedgerCalculator.split(1000, List.of(1, 1, 1))).containsExactly(334L, 333L, 333L);
		assertThat(LedgerCalculator.split(1001, List.of(1, 1, 1))).containsExactly(334L, 334L, 333L);
		assertThat(LedgerCalculator.split(2, List.of(1, 1, 1))).containsExactly(1L, 1L, 0L);
	}

	@Test
	void givesTheLeftoverCentsToTheLargestRemainders() {
		// 100 / 7 : 14,28 - 28,57 - 57,14. Le seul centime restant revient au reste 0,57.
		assertThat(LedgerCalculator.split(100, List.of(1, 2, 4))).containsExactly(14L, 29L, 57L);
		assertThat(LedgerCalculator.split(1250, List.of(1, 1, 3))).containsExactly(250L, 250L, 750L);
	}

	@Test
	void keepsEveryCentAtTheHighestBounds() {
		var weights = Collections.nCopies(1_000, 1_000);

		assertThat(LedgerCalculator.split(100_000_000, weights)).hasSize(1_000).containsOnly(100_000L);
		assertThat(LedgerCalculator.split(99_999_999, weights).stream().mapToLong(Long::longValue).sum())
			.isEqualTo(99_999_999L);
	}

	@Test
	void splitsAlwaysAddUpAndStayWithinOneCentOfTheExactShare() {
		var random = new Random(SEED);
		for (var round = 0; round < 20_000; round++) {
			var amount = random.nextLong(1, LedgerLimits.MAX_AMOUNT_CENTS + 1);
			var weights = weights(random, random.nextInt(1, 25));
			var total = weights.stream().mapToLong(Integer::longValue).sum();

			var owed = LedgerCalculator.split(amount, weights);

			assertThat(owed.stream().mapToLong(Long::longValue).sum()).isEqualTo(amount);
			for (var index = 0; index < weights.size(); index++) {
				assertThat(Math.abs(owed.get(index) * total - amount * weights.get(index))).isLessThan(total);
			}
		}
	}

	@Test
	void computesBalancesFromExpensesAndSettlements() {
		var book = new LedgerBook(
			participants(ALINE, MALO, NOE, ZOE),
			List.of(expense(ALINE, 9_000, new Split(ALINE, null, 3_000), new Split(MALO, null, 3_000), new Split(NOE, null, 3_000)),
				expense(MALO, 1_500, new Split(NOE, null, 1_500))),
			List.of(new Settlement(UUID.randomUUID(), NOE, ALINE, 2_000, DAY)), List.of());

		var balances = LedgerCalculator.balances(book);

		assertThat(balances).containsExactly(
			new Balance(ALINE, 9_000, 3_000, 4_000),
			new Balance(MALO, 1_500, 3_000, -1_500),
			new Balance(NOE, 0, 4_500, -2_500));
		assertThat(LedgerCalculator.transfers(balances)).containsExactly(
			new Transfer(NOE, ALINE, 2_500),
			new Transfer(MALO, ALINE, 1_500));
	}

	@Test
	void breaksTiesBetweenEqualDebtsByParticipantOrder() {
		var balances = List.of(
			new Balance(ALINE, 0, 500, -500), new Balance(MALO, 500, 0, 500),
			new Balance(NOE, 0, 500, -500), new Balance(ZOE, 500, 0, 500));

		assertThat(LedgerCalculator.transfers(balances)).containsExactly(
			new Transfer(ALINE, MALO, 500), new Transfer(NOE, ZOE, 500));
	}

	@Test
	void proposesNothingWhenEverythingIsSettled() {
		var book = new LedgerBook(
			participants(ALINE, MALO),
			List.of(expense(ALINE, 1_000, new Split(MALO, null, 1_000))),
			List.of(new Settlement(UUID.randomUUID(), MALO, ALINE, 1_000, DAY)), List.of());

		assertThat(LedgerCalculator.transfers(LedgerCalculator.balances(book))).isEmpty();
		assertThat(LedgerCalculator.transfers(List.of())).isEmpty();
	}

	@Test
	void balancesCancelOutAndTransfersSettleEveryone() {
		var random = new Random(SEED);
		for (var round = 0; round < 3_000; round++) {
			var book = randomBook(random);

			var balances = LedgerCalculator.balances(book);
			var transfers = LedgerCalculator.transfers(balances);

			assertThat(balances.stream().mapToLong(Balance::balanceCents).sum()).isZero();
			assertThat(transfers.size()).isLessThanOrEqualTo(Math.max(0, balances.size() - 1));
			var remaining = new HashMap<UUID, Long>();
			balances.forEach((balance) -> remaining.put(balance.participantId(), balance.balanceCents()));
			for (var transfer : transfers) {
				assertThat(transfer.amountCents()).isPositive();
				remaining.merge(transfer.from(), transfer.amountCents(), Long::sum);
				remaining.merge(transfer.to(), -transfer.amountCents(), Long::sum);
			}
			assertThat(remaining.values()).allMatch((cents) -> cents == 0);
			assertThat(LedgerCalculator.transfers(balances)).isEqualTo(transfers);
		}
	}

	private LedgerBook randomBook(Random random) {
		var people = IntStream.range(0, random.nextInt(2, 15)).mapToObj((index) -> new UUID(1, index)).toList();
		var expenses = new ArrayList<Expense>();
		for (var count = random.nextInt(0, 12); count > 0; count--) {
			var beneficiaries = new ArrayList<>(people);
			Collections.shuffle(beneficiaries, random);
			var chosen = beneficiaries.subList(0, random.nextInt(1, people.size() + 1));
			var amount = random.nextLong(1, LedgerLimits.MAX_AMOUNT_CENTS + 1);
			var owed = LedgerCalculator.split(amount, weights(random, chosen.size()));
			expenses.add(expense(people.get(random.nextInt(people.size())), amount,
				IntStream.range(0, chosen.size())
					.mapToObj((index) -> new Split(chosen.get(index), null, owed.get(index)))
					.toArray(Split[]::new)));
		}
		var settlements = new ArrayList<Settlement>();
		for (var count = random.nextInt(0, 6); count > 0; count--) {
			var from = random.nextInt(people.size());
			var to = (from + random.nextInt(1, people.size())) % people.size();
			settlements.add(new Settlement(UUID.randomUUID(), people.get(from), people.get(to),
				random.nextLong(1, LedgerLimits.MAX_AMOUNT_CENTS + 1), DAY));
		}
		return new LedgerBook(participants(people.toArray(UUID[]::new)), expenses, settlements, List.of());
	}

	private List<Integer> weights(Random random, int size) {
		return IntStream.range(0, size).mapToObj((index) -> random.nextInt(1, (int) LedgerLimits.MAX_SHARES + 1)).toList();
	}

	private List<LedgerParticipant> participants(UUID... ids) {
		return List.of(ids).stream().map((id) -> new LedgerParticipant(id, id.toString(), null, false, false)).toList();
	}

	private Expense expense(UUID paidBy, long amountCents, Split... splits) {
		return new Expense(UUID.randomUUID(), "Depense", amountCents, paidBy, DAY, LedgerSplitMode.EQUAL, List.of(splits), null);
	}
}
