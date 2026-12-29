package fr.lesroutesoubliees.routesoubliees.shared.security;

/**
 * Personne au nom de laquelle la requete est traitee.
 *
 * <p>{@code impersonatedBy} : adresse du compte reellement authentifie lorsqu'un administrateur
 * general agit a la place de cette personne, nul sinon.
 */
public record CloudflareAccessPrincipal(String subject, String email, String impersonatedBy) {

	public CloudflareAccessPrincipal(String subject, String email) {
		this(subject, email, null);
	}

	public boolean impersonated() {
		return impersonatedBy != null;
	}

	public String name() {
		return email == null || email.isBlank() ? subject : email;
	}
}
