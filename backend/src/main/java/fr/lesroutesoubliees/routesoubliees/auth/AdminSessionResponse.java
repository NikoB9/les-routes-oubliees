package fr.lesroutesoubliees.routesoubliees.auth;

import java.util.List;

public record AdminSessionResponse(
	boolean authenticated,
	String email,
	boolean general,
	List<AdminSection> sections
) {
}
