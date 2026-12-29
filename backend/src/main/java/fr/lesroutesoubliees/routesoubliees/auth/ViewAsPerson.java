package fr.lesroutesoubliees.routesoubliees.auth;

import java.util.UUID;

import fr.lesroutesoubliees.routesoubliees.shared.security.CloudflareAccessPrincipal;

/**
 * Personne connue de l'application, administrateur actif ou visiteur du portail.
 *
 * <p>{@code subject} est nul pour un administrateur qui n'est jamais venu sur le portail.
 */
public record ViewAsPerson(
	UUID id,
	String email,
	String subject,
	String adminLabel,
	String adventurerName,
	String accessMode,
	ViewAsAdminLevel adminLevel
) {

	/**
	 * Le sujet provisoire est remplace par le vrai des la premiere visite de la personne : le
	 * portail reassocie une identite par son adresse.
	 */
	public CloudflareAccessPrincipal principalFor(CloudflareAccessPrincipal real) {
		return new CloudflareAccessPrincipal(subject == null ? "view-as:" + id : subject, email, real.email());
	}
}
