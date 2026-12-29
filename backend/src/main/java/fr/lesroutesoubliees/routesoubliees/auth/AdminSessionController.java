package fr.lesroutesoubliees.routesoubliees.auth;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/admin")
class AdminSessionController {

	private final AdminAllowlistService allowlist;
	private final AdminIdentity identity;

	AdminSessionController(AdminAllowlistService allowlist, AdminIdentity identity) {
		this.allowlist = allowlist;
		this.identity = identity;
	}

	@OpenToEveryAdmin
	@GetMapping("/me")
	ResponseEntity<AdminSessionResponse> me(Authentication authentication, CsrfToken csrfToken) {
		csrfToken.getToken();
		var email = identity.email(authentication);
		var access = allowlist.activeAccess(email)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Accès administrateur retiré."));
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(new AdminSessionResponse(true, email, access.general(), access.orderedSections()));
	}
}
