package fr.lesroutesoubliees.routesoubliees.auth;

import java.util.Set;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record AdminAllowedEmailCreateRequest(
	@NotBlank @Email @Size(max = 320) String email,
	@Size(max = 120) String label,
	@NotNull Boolean general,
	@NotNull Set<@NotNull AdminSection> sections
) {
}
