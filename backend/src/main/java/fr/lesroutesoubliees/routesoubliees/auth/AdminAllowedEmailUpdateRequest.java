package fr.lesroutesoubliees.routesoubliees.auth;

import java.time.OffsetDateTime;
import java.util.Set;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record AdminAllowedEmailUpdateRequest(
	@Size(max = 120) String label,
	boolean active,
	@NotNull Boolean general,
	@NotNull Set<@NotNull AdminSection> sections,
	@NotNull OffsetDateTime expectedUpdatedAt
) {
}
