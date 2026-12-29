package fr.lesroutesoubliees.routesoubliees.ledger;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.SqlArrayValue;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import fr.lesroutesoubliees.routesoubliees.audit.AuditService;

/** Personnes pouvant avancer ou devoir de l'argent : les aventuriers et des participants externes. */
@Service
public class LedgerParticipantService {

	private static final String LEDGER_ORDER = "a.display_order nulls last, lp.created_at, lp.id";

	private static final String USED = """
		(exists (select 1 from ledger_expenses e where e.paid_by = lp.id)
		 or exists (select 1 from ledger_expense_splits s where s.participant_id = lp.id)
		 or exists (select 1 from ledger_settlements t where lp.id in (t.from_participant, t.to_participant))
		 or exists (select 1 from ledger_repayments r where lp.id in (r.from_participant, r.to_participant)))
		""";

	private final JdbcTemplate jdbc;
	private final AuditService audit;
	private final Clock clock;

	LedgerParticipantService(JdbcTemplate jdbc, AuditService audit, Clock clock) {
		this.jdbc = jdbc;
		this.audit = audit;
		this.clock = clock;
	}

	/** Inscrit un aventurier dont la fiche est deja ecrite en base dans la transaction courante. */
	@Transactional
	public void enrollAdventurer(UUID adventurerId) {
		insert(UUID.randomUUID(), adventurerId, null);
	}

	/** Retire un aventurier sur le point d'etre supprime ; 409 s'il figure dans les comptes. */
	@Transactional
	public void withdrawAdventurer(UUID adventurerId) {
		jdbc.queryForList("select id from ledger_participants where adventurer_id = ? for update", UUID.class, adventurerId)
			.forEach((id) -> deleteUnused(id,
				"Cet aventurier figure dans les comptes de la Compagnie et ne peut pas être supprimé."));
	}

	@Transactional
	void createExternal(LedgerParticipantRequest request, String actorEmail) {
		var id = UUID.randomUUID();
		insert(id, null, request.name().trim());
		audit.record(actorEmail, "LEDGER_PARTICIPANT_CREATED", "LEDGER_PARTICIPANT", id.toString(),
			"Participant externe ajouté aux comptes");
	}

	@Transactional
	void renameExternal(UUID id, LedgerParticipantRequest request, String actorEmail) {
		lockExternal(id);
		jdbc.update("update ledger_participants set external_name = ? where id = ?", request.name().trim(), id);
		audit.record(actorEmail, "LEDGER_PARTICIPANT_UPDATED", "LEDGER_PARTICIPANT", id.toString(),
			"Participant externe renommé");
	}

	@Transactional
	void deleteExternal(UUID id, String actorEmail) {
		lockExternal(id);
		deleteUnused(id, "Ce participant figure dans les comptes et ne peut pas être supprimé.");
		audit.record(actorEmail, "LEDGER_PARTICIPANT_DELETED", "LEDGER_PARTICIPANT", id.toString(),
			"Participant externe supprimé des comptes");
	}

	List<LedgerParticipant> listInLedgerOrder() {
		return jdbc.query("""
			select lp.id, lp.adventurer_id, coalesce(a.name, lp.external_name) as name,
			       coalesce(not a.visible, false) as hidden,
			       lp.adventurer_id is null and not %s as removable
			from ledger_participants lp
			left join adventurers a on a.id = lp.adventurer_id
			order by %s
			""".formatted(USED, LEDGER_ORDER),
			(rs, rowNum) -> new LedgerParticipant(
				rs.getObject("id", UUID.class),
				rs.getString("name"),
				rs.getObject("adventurer_id", UUID.class),
				rs.getBoolean("hidden"),
				rs.getBoolean("removable")));
	}

	/**
	 * Verifie que les participants existent et les rend dans l'ordre du carnet.
	 *
	 * <p>Le verrou partage retient toute suppression concurrente jusqu'a la fin de l'ecriture
	 * qui les reference.
	 */
	List<UUID> requireInLedgerOrder(Collection<UUID> ids) {
		var wanted = Set.copyOf(ids);
		var known = jdbc.queryForList("""
			select lp.id
			from ledger_participants lp
			left join adventurers a on a.id = lp.adventurer_id
			where lp.id = any(?)
			order by %s
			for key share of lp
			""".formatted(LEDGER_ORDER), UUID.class, new SqlArrayValue("uuid", wanted.toArray()));
		if (known.size() != wanted.size()) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Participant inconnu.");
		}
		return known;
	}

	private void insert(UUID id, UUID adventurerId, String externalName) {
		jdbc.update("""
			insert into ledger_participants(id, adventurer_id, external_name, created_at)
			values (?, ?, ?, ?)
			""", id, adventurerId, externalName, OffsetDateTime.now(clock).withOffsetSameInstant(ZoneOffset.UTC));
	}

	private void lockExternal(UUID id) {
		var external = jdbc.queryForList(
			"select adventurer_id is null from ledger_participants where id = ? for update", Boolean.class, id);
		if (external.isEmpty()) {
			throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Participant introuvable.");
		}
		if (!external.getFirst()) {
			throw new ResponseStatusException(HttpStatus.CONFLICT, "Un aventurier se modifie depuis sa fiche.");
		}
	}

	/** A appeler sur une ligne verrouillee, sans quoi une depense pourrait la referencer entre-temps. */
	private void deleteUnused(UUID id, String refusal) {
		var deleted = jdbc.update("delete from ledger_participants lp where lp.id = ? and not " + USED, id);
		if (deleted == 0) {
			throw new ResponseStatusException(HttpStatus.CONFLICT, refusal);
		}
	}
}
