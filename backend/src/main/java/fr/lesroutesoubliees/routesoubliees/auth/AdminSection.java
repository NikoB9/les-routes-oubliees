package fr.lesroutesoubliees.routesoubliees.auth;

/**
 * Onglets d'administration delegables.
 *
 * <p>Le tableau de bord et la gestion des administrateurs en sont absents : ils restent donc
 * reserves aux administrateurs generaux par construction. Toute nouvelle valeur doit aussi
 * etre admise par la contrainte {@code ck_admin_section_grants_section}.
 */
public enum AdminSection {
	NOTEBOOK,
	MEDIA,
	AUDIT,
	RADAR,
	PORTAL,
	HOME,
	GROUP,
	ADVENTURERS,
	MAP,
	SETTINGS,
	LEDGER
}
