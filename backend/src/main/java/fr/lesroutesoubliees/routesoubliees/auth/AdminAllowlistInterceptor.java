package fr.lesroutesoubliees.routesoubliees.auth;

import java.io.IOException;

import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Controle des droits par section sur {@code /api/admin/**}.
 *
 * <p>Les droits sont relus en base a chaque requete : un retrait prend effet immediatement.
 */
@Component
class AdminAllowlistInterceptor implements HandlerInterceptor {

	private final AdminAllowlistService allowlist;
	private final AdminIdentity identity;

	AdminAllowlistInterceptor(AdminAllowlistService allowlist, AdminIdentity identity) {
		this.allowlist = allowlist;
		this.identity = identity;
	}

	@Override
	public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws IOException {
		var email = identity.email(SecurityContextHolder.getContext().getAuthentication());
		if (allowlist.activeAccess(email).filter((access) -> isOpenTo(access, handler)).isPresent()) {
			return true;
		}
		response.sendError(HttpStatus.FORBIDDEN.value());
		return false;
	}

	private boolean isOpenTo(AdminAccess access, Object handler) {
		if (!(handler instanceof HandlerMethod method)) {
			return access.general();
		}
		if (method.hasMethodAnnotation(OpenToEveryAdmin.class)) {
			return true;
		}
		var required = method.getMethodAnnotation(RequiresAdminSection.class);
		if (required == null) {
			required = AnnotatedElementUtils.findMergedAnnotation(method.getBeanType(), RequiresAdminSection.class);
		}
		return required == null ? access.general() : access.allowsAnyOf(required.value());
	}
}
