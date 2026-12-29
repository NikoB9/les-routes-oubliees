package fr.lesroutesoubliees.routesoubliees.auth;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Ouvre un point d'entree {@code /api/admin/**} aux administrateurs limites auxquels au moins
 * une des sections citees est attribuee.
 *
 * <p>Posee sur une methode, elle remplace celle de la classe. Sans aucune annotation, seul un
 * administrateur general passe : un oubli ferme l'acces au lieu de l'ouvrir.
 */
@Documented
@Retention(RetentionPolicy.RUNTIME)
@Target({ ElementType.TYPE, ElementType.METHOD })
public @interface RequiresAdminSection {

	AdminSection[] value();
}
