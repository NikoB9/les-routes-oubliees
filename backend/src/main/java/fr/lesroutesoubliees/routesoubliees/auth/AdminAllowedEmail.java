package fr.lesroutesoubliees.routesoubliees.auth;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.EnumSet;
import java.util.Set;
import java.util.UUID;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;

@Entity
@Table(name = "admin_allowed_emails")
class AdminAllowedEmail {

	@Id
	private UUID id;

	@Column(nullable = false, length = 320, unique = true)
	private String email;

	@Column(length = 120)
	private String label;

	@Column(nullable = false)
	private boolean active;

	@Column(name = "general_admin", nullable = false)
	private boolean generalAdmin;

	@ElementCollection
	@CollectionTable(name = "admin_section_grants", joinColumns = @JoinColumn(name = "admin_id"))
	@Column(name = "section", nullable = false, length = 32)
	@Enumerated(EnumType.STRING)
	private Set<AdminSection> sections = EnumSet.noneOf(AdminSection.class);

	@Column(name = "created_at", nullable = false)
	private OffsetDateTime createdAt;

	@Column(name = "updated_at", nullable = false)
	private OffsetDateTime updatedAt;

	protected AdminAllowedEmail() {
	}

	AdminAllowedEmail(String email, String label, AdminAccess access) {
		this.id = UUID.randomUUID();
		this.email = email;
		this.label = label;
		this.active = true;
		grant(access);
	}

	UUID id() {
		return id;
	}

	String email() {
		return email;
	}

	String label() {
		return label;
	}

	boolean active() {
		return active;
	}

	AdminAccess access() {
		return new AdminAccess(generalAdmin, sections);
	}

	boolean activeGeneral() {
		return active && generalAdmin;
	}

	OffsetDateTime createdAt() {
		return createdAt;
	}

	OffsetDateTime updatedAt() {
		return updatedAt;
	}

	void update(String label, boolean active, AdminAccess access) {
		this.label = label;
		this.active = active;
		grant(access);
		updatedAt = now();
	}

	private void grant(AdminAccess access) {
		generalAdmin = access.general();
		sections.retainAll(access.sections());
		sections.addAll(access.sections());
	}

	@PrePersist
	void prePersist() {
		var now = now();
		createdAt = now;
		updatedAt = now;
	}

	/** PostgreSQL s'arrete a la microseconde : la date rendue doit etre celle qui sera relue. */
	private static OffsetDateTime now() {
		return OffsetDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
	}
}
