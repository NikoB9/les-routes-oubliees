package fr.lesroutesoubliees.routesoubliees.auth;

import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Volontairement sans {@code @RequiresAdminSection} : reserve aux administrateurs generaux. */
@RestController
@RequestMapping("/api/admin/view-as")
class ViewAsController {

	private final ViewAsService viewAs;
	private final AdminIdentity identity;

	ViewAsController(ViewAsService viewAs, AdminIdentity identity) {
		this.viewAs = viewAs;
		this.identity = identity;
	}

	@GetMapping
	ResponseEntity<List<ViewAsPersonResponse>> list(Authentication authentication) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore())
			.body(viewAs.listOthers(identity.email(authentication)).stream().map(ViewAsPersonResponse::from).toList());
	}

	/** Controle le choix et l'inscrit a l'audit. Les droits sont reverifies a chaque requete suivante. */
	@PostMapping
	ResponseEntity<ViewAsPersonResponse> start(@Valid @RequestBody ViewAsRequest request, Authentication authentication) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore())
			.body(ViewAsPersonResponse.from(viewAs.start(request.personId(), identity.email(authentication))));
	}
}

record ViewAsRequest(@NotNull UUID personId) {
}

record ViewAsPersonResponse(
	UUID id,
	String email,
	String adminLabel,
	String adventurerName,
	String accessMode,
	ViewAsAdminLevel adminLevel
) {

	static ViewAsPersonResponse from(ViewAsPerson person) {
		return new ViewAsPersonResponse(person.id(), person.email(), person.adminLabel(), person.adventurerName(),
			person.accessMode(), person.adminLevel());
	}
}
