package fr.lesroutesoubliees.routesoubliees.auth;

import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/** Droits d'un administrateur actif : general, ou limite aux sections citees. */
record AdminAccess(boolean general, Set<AdminSection> sections) {

	static final AdminAccess GENERAL = new AdminAccess(true, Set.of());

	AdminAccess {
		sections = Set.copyOf(sections);
	}

	boolean allowsAnyOf(AdminSection... candidates) {
		return general || Arrays.stream(candidates).anyMatch(sections::contains);
	}

	List<AdminSection> orderedSections() {
		return sections.stream().sorted().toList();
	}

	String auditLabel() {
		return general
			? "administrateur général"
			: "accès limité (" + orderedSections().stream().map(Enum::name).collect(Collectors.joining(", ")) + ")";
	}
}
