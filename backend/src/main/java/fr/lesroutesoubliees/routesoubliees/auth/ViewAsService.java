package fr.lesroutesoubliees.routesoubliees.auth;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import fr.lesroutesoubliees.routesoubliees.audit.AuditService;

/** Personnes a la place desquelles un administrateur general peut ouvrir l'application. */
@Service
public class ViewAsService {

	private static final String PEOPLE = """
		select coalesce(identity.id, admin.id) as id,
		       coalesce(identity.normalized_email, admin.email) as email,
		       identity.cloudflare_subject, admin.label, adventurer.name as adventurer_name,
		       coalesce(identity.access_mode, 'UNASSIGNED') as access_mode, admin.general_admin
		from portal_identities identity
		full join (select id, email, label, general_admin from admin_allowed_emails where active) admin
			on admin.email = identity.normalized_email
		left join adventurers adventurer on adventurer.id = identity.adventurer_id
		""";

	private final JdbcTemplate jdbc;
	private final AuditService audit;

	ViewAsService(JdbcTemplate jdbc, AuditService audit) {
		this.jdbc = jdbc;
		this.audit = audit;
	}

	@Transactional(readOnly = true)
	List<ViewAsPerson> listOthers(String ownEmail) {
		return jdbc.query(PEOPLE + """
			where coalesce(identity.normalized_email, admin.email) <> ?
			order by (admin.id is null), adventurer.display_order nulls last, email
			""", this::mapPerson, ownEmail);
	}

	/**
	 * Accepte aussi l'identifiant d'administrateur : une identite portail nait pendant l'essai si
	 * la personne n'est jamais venue, et l'identifiant deja transmis doit rester valable.
	 */
	@Transactional(readOnly = true)
	public Optional<ViewAsPerson> find(UUID id) {
		return jdbc.query(PEOPLE + "where identity.id = ? or admin.id = ?", this::mapPerson, id, id).stream()
			.findFirst();
	}

	@Transactional
	ViewAsPerson start(UUID id, String actorEmail) {
		var person = find(id)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Personne introuvable."));
		audit.record(actorEmail, "VIEW_AS_STARTED", "VIEW_AS", id.toString(),
			"Application ouverte à la place de " + person.email());
		return person;
	}

	private ViewAsPerson mapPerson(ResultSet rs, int rowNum) throws SQLException {
		var general = rs.getObject("general_admin", Boolean.class);
		var level = general == null
			? ViewAsAdminLevel.NONE
			: general ? ViewAsAdminLevel.GENERAL : ViewAsAdminLevel.LIMITED;
		return new ViewAsPerson(
			rs.getObject("id", UUID.class),
			rs.getString("email"),
			rs.getString("cloudflare_subject"),
			rs.getString("label"),
			rs.getString("adventurer_name"),
			rs.getString("access_mode"),
			level);
	}
}
