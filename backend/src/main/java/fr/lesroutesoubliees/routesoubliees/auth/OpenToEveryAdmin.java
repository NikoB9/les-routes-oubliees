package fr.lesroutesoubliees.routesoubliees.auth;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** Ouvre un point d'entree a tout administrateur actif, quelles que soient ses sections. */
@Documented
@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.METHOD)
@interface OpenToEveryAdmin {
}
