package fr.lesroutesoubliees.routesoubliees.auth;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record AdminAllowedEmailResponse(
	UUID id,
	String email,
	String label,
	boolean active,
	boolean general,
	List<AdminSection> sections,
	OffsetDateTime createdAt,
	OffsetDateTime updatedAt
) {

	static AdminAllowedEmailResponse from(AdminAllowedEmail allowedEmail) {
		var access = allowedEmail.access();
		return new AdminAllowedEmailResponse(
			allowedEmail.id(),
			allowedEmail.email(),
			allowedEmail.label(),
			allowedEmail.active(),
			access.general(),
			access.orderedSections(),
			allowedEmail.createdAt(),
			allowedEmail.updatedAt());
	}
}
