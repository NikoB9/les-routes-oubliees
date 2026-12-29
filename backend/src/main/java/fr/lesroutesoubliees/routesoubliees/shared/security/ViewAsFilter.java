package fr.lesroutesoubliees.routesoubliees.shared.security;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Optional;
import java.util.UUID;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import fr.lesroutesoubliees.routesoubliees.auth.AdminAllowlistService;
import fr.lesroutesoubliees.routesoubliees.auth.ViewAsService;

/**
 * Traite la requete d'un administrateur general a la place d'une autre personne.
 *
 * <p>L'en-tete ne porte qu'un identifiant et n'accorde rien : le compte authentifie par le JWT
 * doit etre administrateur general actif, ce qui est relu en base a chaque requete. La personne
 * visee recoit ses propres droits, jamais ceux de l'administrateur.
 *
 * <p>Un en-tete refuse interrompt la requete. Continuer sous le vrai compte ferait ecrire sous
 * un autre nom que celui affiche.
 */
@Component
class ViewAsFilter extends OncePerRequestFilter {

	static final String VIEW_AS_HEADER = "X-LRO-View-As";

	private static final String REFUSED_BODY = """
		{"type":"about:blank","title":"Forbidden","status":403,\
		"detail":"Cette vue à la place d'un autre n'est plus autorisée.","code":"view-as-refused"}""";

	private final AdminAllowlistService adminAllowlist;
	private final ViewAsService viewAs;

	ViewAsFilter(AdminAllowlistService adminAllowlist, ViewAsService viewAs) {
		this.adminAllowlist = adminAllowlist;
		this.viewAs = viewAs;
	}

	@Override
	protected void doFilterInternal(
		HttpServletRequest request,
		HttpServletResponse response,
		FilterChain filterChain
	) throws ServletException, IOException {
		var header = request.getHeader(VIEW_AS_HEADER);
		var authentication = SecurityContextHolder.getContext().getAuthentication();
		if (header == null || authentication == null) {
			filterChain.doFilter(request, response);
			return;
		}

		var person = authentication.getPrincipal() instanceof CloudflareAccessPrincipal real
			&& adminAllowlist.isActiveGeneral(real.email())
				? personId(header).flatMap(viewAs::find).map((found) -> found.principalFor(real))
				: Optional.<CloudflareAccessPrincipal>empty();
		if (person.isEmpty()) {
			SecurityContextHolder.clearContext();
			refuse(response);
			return;
		}

		var authorities = new ArrayList<SimpleGrantedAuthority>();
		authorities.add(new SimpleGrantedAuthority("ROLE_USER"));
		if (adminAllowlist.isAllowed(person.get().email())) {
			authorities.add(new SimpleGrantedAuthority("ROLE_ADMIN"));
		}
		var context = SecurityContextHolder.createEmptyContext();
		context.setAuthentication(new UsernamePasswordAuthenticationToken(person.get(), null, authorities));
		SecurityContextHolder.setContext(context);
		filterChain.doFilter(request, response);
	}

	private Optional<UUID> personId(String header) {
		try {
			return Optional.of(UUID.fromString(header));
		}
		catch (IllegalArgumentException exception) {
			return Optional.empty();
		}
	}

	private void refuse(HttpServletResponse response) throws IOException {
		response.setStatus(HttpStatus.FORBIDDEN.value());
		response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
		response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
		response.setCharacterEncoding(StandardCharsets.UTF_8.name());
		response.getWriter().write(REFUSED_BODY);
	}
}
