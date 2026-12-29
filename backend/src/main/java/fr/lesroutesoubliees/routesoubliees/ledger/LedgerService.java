package fr.lesroutesoubliees.routesoubliees.ledger;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import fr.lesroutesoubliees.routesoubliees.audit.AuditService;
import fr.lesroutesoubliees.routesoubliees.ledger.LedgerBook.Expense;
import fr.lesroutesoubliees.routesoubliees.ledger.LedgerBook.Repayment;
import fr.lesroutesoubliees.routesoubliees.ledger.LedgerBook.Settlement;
import fr.lesroutesoubliees.routesoubliees.ledger.LedgerBook.Split;

@Service
class LedgerService {

	/** Un remboursement declare a 0 h 30 porte la date du jour en France, pas celle de la veille. */
	private static final ZoneId LEDGER_ZONE = ZoneId.of("Europe/Paris");

	private final JdbcTemplate jdbc;
	private final LedgerParticipantService participants;
	private final AuditService audit;
	private final Clock clock;

	LedgerService(JdbcTemplate jdbc, LedgerParticipantService participants, AuditService audit, Clock clock) {
		this.jdbc = jdbc;
		this.participants = participants;
		this.audit = audit;
		this.clock = clock;
	}

	/** Lecture figee : les requetes successives doivent voir le meme etat pour que les soldes s'annulent. */
	@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
	LedgerSummaryResponse summary(Optional<UUID> viewerAdventurerId) {
		var book = loadBook();
		return summarize(book, peopleById(book), viewerAdventurerId);
	}

	/** Voir {@link #summary} pour l'isolation. */
	@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
	AdminLedgerResponse ledger() {
		var book = loadBook();
		var people = peopleById(book);
		var summary = summarize(book, people, Optional.empty());
		return new AdminLedgerResponse(
			summary.totalCents(),
			summary.balances(),
			summary.transfers(),
			summary.pendingRepayments(),
			book.participants(),
			book.expenses().stream().map((expense) -> toResponse(expense, people)).toList(),
			book.settlements().stream()
				.map((settlement) -> new LedgerSettlementResponse(
					settlement.id(),
					people.get(settlement.from()),
					people.get(settlement.to()),
					settlement.amountCents(),
					settlement.settledOn()))
				.toList());
	}

	@Transactional
	void createExpense(LedgerExpenseRequest request, String actorEmail) {
		requireFourDigitYear(request.spentOn());
		var splits = computeSplits(request);
		var id = UUID.randomUUID();
		var now = now();
		jdbc.update("""
			insert into ledger_expenses(
				id, label, amount_cents, paid_by, spent_on, split_mode, created_by, created_at, updated_at
			)
			values (?, ?, ?, ?, ?, ?, ?, ?, ?)
			""", id, request.label().trim(), request.amountCents(), request.paidBy(), request.spentOn(),
			request.splitMode().name(), actorEmail, now, now);
		insertSplits(id, splits);
		audit.record(actorEmail, "LEDGER_EXPENSE_CREATED", "LEDGER_EXPENSE", id.toString(), "Dépense ajoutée");
	}

	@Transactional
	void updateExpense(UUID id, LedgerExpenseUpdateRequest update, String actorEmail) {
		var request = update.expense();
		requireFourDigitYear(request.spentOn());
		var splits = computeSplits(request);
		var updated = jdbc.update("""
			update ledger_expenses
			set label = ?, amount_cents = ?, paid_by = ?, spent_on = ?, split_mode = ?, updated_at = ?
			where id = ? and updated_at = ?
			""", request.label().trim(), request.amountCents(), request.paidBy(), request.spentOn(),
			request.splitMode().name(), now(), id, update.expectedUpdatedAt());
		if (updated == 0) {
			throw missingOrOutdated(id);
		}
		jdbc.update("delete from ledger_expense_splits where expense_id = ?", id);
		insertSplits(id, splits);
		audit.record(actorEmail, "LEDGER_EXPENSE_UPDATED", "LEDGER_EXPENSE", id.toString(), "Dépense modifiée");
	}

	@Transactional
	void deleteExpense(UUID id, String actorEmail) {
		requireFound(jdbc.update("delete from ledger_expenses where id = ?", id), "Dépense introuvable.");
		audit.record(actorEmail, "LEDGER_EXPENSE_DELETED", "LEDGER_EXPENSE", id.toString(), "Dépense supprimée");
	}

	@Transactional
	void createSettlement(LedgerSettlementRequest request, String actorEmail) {
		requireFourDigitYear(request.settledOn());
		if (request.from().equals(request.to())) {
			throw badRequest("Un remboursement relie deux participants différents.");
		}
		participants.requireInLedgerOrder(List.of(request.from(), request.to()));
		if (repaymentIsPending(request.from(), request.to())) {
			throw new ResponseStatusException(HttpStatus.CONFLICT,
				"Une déclaration attend déjà votre décision entre ces deux personnes. Validez-la ou refusez-la d'abord.");
		}
		insertSettlement(request.from(), request.to(), request.amountCents(), request.settledOn(), actorEmail);
	}

	private void insertSettlement(UUID from, UUID to, long amountCents, LocalDate settledOn, String actorEmail) {
		var id = UUID.randomUUID();
		jdbc.update("""
			insert into ledger_settlements(
				id, from_participant, to_participant, amount_cents, settled_on, created_by, created_at
			)
			values (?, ?, ?, ?, ?, ?, ?)
			""", id, from, to, amountCents, settledOn, actorEmail, now());
		audit.record(actorEmail, "LEDGER_SETTLEMENT_CREATED", "LEDGER_SETTLEMENT", id.toString(),
			"Remboursement ajouté");
	}

	@Transactional
	void deleteSettlement(UUID id, String actorEmail) {
		requireFound(jdbc.update("delete from ledger_settlements where id = ?", id), "Remboursement introuvable.");
		audit.record(actorEmail, "LEDGER_SETTLEMENT_DELETED", "LEDGER_SETTLEMENT", id.toString(),
			"Remboursement supprimé");
	}

	/**
	 * Debiteur autorise a declarer ce versement : les comptes doivent le lui proposer tel quel.
	 *
	 * <p>Voir {@link #summary} pour l'isolation. Lecture separee de l'ecriture : a ce niveau, deux
	 * declarations simultanees echoueraient en erreur de serialisation au lieu d'un 409.
	 */
	@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
	UUID requireDebtor(Optional<UUID> adventurerId, LedgerRepaymentRequest request) {
		var book = loadBook();
		var from = viewerParticipantId(book, adventurerId)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN,
				"Seul un aventurier peut déclarer un remboursement."));
		var due = LedgerCalculator.transfers(LedgerCalculator.balances(book)).stream()
			.anyMatch((transfer) -> transfer.from().equals(from)
				&& transfer.to().equals(request.to())
				&& transfer.amountCents() == request.amountCents());
		if (!due) {
			throw new ResponseStatusException(HttpStatus.CONFLICT,
				"Les comptes ont changé : ce remboursement n'est plus à faire tel quel.");
		}
		return from;
	}

	@Transactional
	void declareRepayment(UUID from, LedgerRepaymentRequest request, String actorEmail) {
		var id = UUID.randomUUID();
		var declared = jdbc.update("""
			insert into ledger_repayments(
				id, from_participant, to_participant, amount_cents, declared_on, declared_by, created_at
			)
			values (?, ?, ?, ?, ?, ?, ?)
			on conflict (from_participant, to_participant) do nothing
			""", id, from, request.to(), request.amountCents(), LocalDate.now(clock.withZone(LEDGER_ZONE)),
			actorEmail, now());
		if (declared == 0) {
			throw new ResponseStatusException(HttpStatus.CONFLICT, "Ce remboursement est déjà déclaré.");
		}
		audit.record(actorEmail, "LEDGER_REPAYMENT_DECLARED", "LEDGER_REPAYMENT", id.toString(),
			"Remboursement déclaré, en attente de validation");
	}

	/** Le retrait de la declaration fait foi : deux validations simultanees n'inscrivent qu'un remboursement. */
	@Transactional
	void acceptRepayment(UUID id, String actorEmail) {
		var repayment = jdbc.query("""
			delete from ledger_repayments where id = ?
			returning id, from_participant, to_participant, amount_cents, declared_on
			""", this::mapRepayment, id).stream()
			.findFirst()
			.orElseThrow(this::repaymentAlreadyHandled);
		insertSettlement(repayment.from(), repayment.to(), repayment.amountCents(), repayment.declaredOn(), actorEmail);
		audit.record(actorEmail, "LEDGER_REPAYMENT_ACCEPTED", "LEDGER_REPAYMENT", id.toString(),
			"Remboursement déclaré validé");
	}

	@Transactional
	void rejectRepayment(UUID id, String actorEmail) {
		if (jdbc.update("delete from ledger_repayments where id = ?", id) == 0) {
			throw repaymentAlreadyHandled();
		}
		audit.record(actorEmail, "LEDGER_REPAYMENT_REJECTED", "LEDGER_REPAYMENT", id.toString(),
			"Remboursement déclaré refusé");
	}

	private ResponseStatusException repaymentAlreadyHandled() {
		return new ResponseStatusException(HttpStatus.NOT_FOUND,
			"Cette déclaration a déjà été traitée. Rechargez la page pour voir les comptes à jour.");
	}

	private boolean repaymentIsPending(UUID from, UUID to) {
		return jdbc.queryForObject("""
			select exists (select 1 from ledger_repayments where from_participant = ? and to_participant = ?)
			""", Boolean.class, from, to);
	}

	private Optional<UUID> viewerParticipantId(LedgerBook book, Optional<UUID> adventurerId) {
		return adventurerId.flatMap((wanted) -> book.participants().stream()
			.filter((participant) -> wanted.equals(participant.adventurerId()))
			.map(LedgerParticipant::id)
			.findFirst());
	}

	private Repayment mapRepayment(ResultSet rs, int rowNum) throws SQLException {
		return new Repayment(
			rs.getObject("id", UUID.class),
			rs.getObject("from_participant", UUID.class),
			rs.getObject("to_participant", UUID.class),
			rs.getLong("amount_cents"),
			rs.getObject("declared_on", LocalDate.class));
	}

	private List<Split> computeSplits(LedgerExpenseRequest request) {
		var requested = new HashMap<UUID, LedgerSplitRequest>();
		for (var split : request.splits()) {
			requireOnlyTheFieldOfTheMode(request.splitMode(), split);
			if (requested.put(split.participantId(), split) != null) {
				throw badRequest("Un bénéficiaire ne peut figurer qu'une fois dans la répartition.");
			}
		}
		var referenced = new ArrayList<>(requested.keySet());
		referenced.add(request.paidBy());
		var beneficiaries = participants.requireInLedgerOrder(referenced).stream()
			.filter(requested::containsKey)
			.map(requested::get)
			.toList();
		var owed = switch (request.splitMode()) {
			case EQUAL -> LedgerCalculator.split(request.amountCents(),
				beneficiaries.stream().map((split) -> 1).toList());
			case SHARES -> LedgerCalculator.split(request.amountCents(),
				beneficiaries.stream().map((split) -> split.shares().intValue()).toList());
			case AMOUNTS -> beneficiaries.stream().map(LedgerSplitRequest::amountCents).toList();
		};
		if (owed.stream().mapToLong(Long::longValue).sum() != request.amountCents()) {
			throw badRequest("La somme des montants répartis doit être égale au montant de la dépense.");
		}
		var splits = new ArrayList<Split>();
		for (var index = 0; index < owed.size(); index++) {
			var beneficiary = beneficiaries.get(index);
			var shares = beneficiary.shares() == null ? null : (Integer) beneficiary.shares().intValue();
			splits.add(new Split(beneficiary.participantId(), shares, owed.get(index)));
		}
		return splits;
	}

	private void requireOnlyTheFieldOfTheMode(LedgerSplitMode mode, LedgerSplitRequest split) {
		var sharesExpected = mode == LedgerSplitMode.SHARES;
		var amountExpected = mode == LedgerSplitMode.AMOUNTS;
		if (sharesExpected != (split.shares() != null) || amountExpected != (split.amountCents() != null)) {
			throw badRequest(switch (mode) {
				case EQUAL -> "Une répartition égale n'accepte ni parts ni montants.";
				case SHARES -> "Une répartition en parts demande un nombre de parts pour chacun, sans montant.";
				case AMOUNTS -> "Une répartition en montants demande un montant pour chacun, sans parts.";
			});
		}
	}

	private void insertSplits(UUID expenseId, List<Split> splits) {
		jdbc.batchUpdate("""
			insert into ledger_expense_splits(expense_id, participant_id, shares, owed_cents)
			values (?, ?, ?, ?)
			""", splits.stream()
			.map((split) -> new Object[] { expenseId, split.participantId(), split.shares(), split.owedCents() })
			.toList());
	}

	private LedgerBook loadBook() {
		var people = participants.listInLedgerOrder();
		var splits = new HashMap<UUID, Map<UUID, Split>>();
		jdbc.query("select expense_id, participant_id, shares, owed_cents from ledger_expense_splits", (rs) -> {
			var participantId = rs.getObject("participant_id", UUID.class);
			splits.computeIfAbsent(rs.getObject("expense_id", UUID.class), (id) -> new HashMap<>())
				.put(participantId, new Split(
					participantId, rs.getObject("shares", Integer.class), rs.getLong("owed_cents")));
		});
		var expenses = jdbc.query("""
			select id, label, amount_cents, paid_by, spent_on, split_mode, updated_at
			from ledger_expenses
			order by spent_on desc, created_at desc, id
			""", (rs, rowNum) -> {
			var id = rs.getObject("id", UUID.class);
			var expenseSplits = splits.get(id);
			return new Expense(
				id,
				rs.getString("label"),
				rs.getLong("amount_cents"),
				rs.getObject("paid_by", UUID.class),
				rs.getObject("spent_on", LocalDate.class),
				LedgerSplitMode.valueOf(rs.getString("split_mode")),
				people.stream()
					.map((person) -> expenseSplits.get(person.id()))
					.filter(Objects::nonNull)
					.toList(),
				rs.getObject("updated_at", OffsetDateTime.class));
		});
		var settlements = jdbc.query("""
			select id, from_participant, to_participant, amount_cents, settled_on
			from ledger_settlements
			order by settled_on desc, created_at desc, id
			""", (rs, rowNum) -> new Settlement(
			rs.getObject("id", UUID.class),
			rs.getObject("from_participant", UUID.class),
			rs.getObject("to_participant", UUID.class),
			rs.getLong("amount_cents"),
			rs.getObject("settled_on", LocalDate.class)));
		var pendingRepayments = jdbc.query("""
			select id, from_participant, to_participant, amount_cents, declared_on
			from ledger_repayments
			order by created_at, id
			""", this::mapRepayment);
		return new LedgerBook(people, expenses, settlements, pendingRepayments);
	}

	private Map<UUID, LedgerPerson> peopleById(LedgerBook book) {
		return book.participants().stream()
			.map((participant) -> new LedgerPerson(participant.id(), participant.name()))
			.collect(Collectors.toMap(LedgerPerson::participantId, Function.identity()));
	}

	private LedgerSummaryResponse summarize(
		LedgerBook book,
		Map<UUID, LedgerPerson> people,
		Optional<UUID> viewerAdventurerId
	) {
		var balances = LedgerCalculator.balances(book);
		return new LedgerSummaryResponse(
			viewerParticipantId(book, viewerAdventurerId).orElse(null),
			book.expenses().stream().mapToLong(Expense::amountCents).reduce(0, Math::addExact),
			balances.stream()
				.map((balance) -> new LedgerBalance(
					balance.participantId(),
					people.get(balance.participantId()).name(),
					balance.paidCents(),
					balance.owedCents(),
					balance.balanceCents()))
				.toList(),
			LedgerCalculator.transfers(balances).stream()
				.map((transfer) -> new LedgerTransfer(
					people.get(transfer.from()), people.get(transfer.to()), transfer.amountCents()))
				.toList(),
			book.pendingRepayments().stream()
				.map((repayment) -> new LedgerRepaymentResponse(
					repayment.id(),
					people.get(repayment.from()),
					people.get(repayment.to()),
					repayment.amountCents(),
					repayment.declaredOn()))
				.toList());
	}

	private LedgerExpenseResponse toResponse(Expense expense, Map<UUID, LedgerPerson> people) {
		return new LedgerExpenseResponse(
			expense.id(),
			expense.label(),
			expense.amountCents(),
			people.get(expense.paidBy()),
			expense.spentOn(),
			expense.splitMode(),
			expense.splits().stream()
				.map((split) -> new LedgerExpenseSplitResponse(
					split.participantId(),
					people.get(split.participantId()).name(),
					split.shares(),
					split.owedCents()))
				.toList(),
			expense.updatedAt());
	}

	/** {@code +999999999-01-01} est lisible par Java, mais ni par PostgreSQL ni par l'interface. */
	private void requireFourDigitYear(LocalDate date) {
		if (date.getYear() < 1 || date.getYear() > 9999) {
			throw badRequest("La date doit être au format AAAA-MM-JJ.");
		}
	}

	private ResponseStatusException missingOrOutdated(UUID expenseId) {
		var exists = jdbc.queryForObject(
			"select exists (select 1 from ledger_expenses where id = ?)", Boolean.class, expenseId);
		return exists
			? new ResponseStatusException(HttpStatus.CONFLICT,
				"Cette dépense a été modifiée entre-temps. Rechargez la page avant de la reprendre.")
			: new ResponseStatusException(HttpStatus.NOT_FOUND, "Dépense introuvable.");
	}

	private void requireFound(int affectedRows, String detail) {
		if (affectedRows == 0) {
			throw new ResponseStatusException(HttpStatus.NOT_FOUND, detail);
		}
	}

	private ResponseStatusException badRequest(String detail) {
		return new ResponseStatusException(HttpStatus.BAD_REQUEST, detail);
	}

	private OffsetDateTime now() {
		return OffsetDateTime.now(clock).withOffsetSameInstant(ZoneOffset.UTC);
	}
}
