package fr.lesroutesoubliees.routesoubliees.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Rejoue la mise a niveau d'une base deja en service, et non la creation d'une base vide. */
class AdminAccessMigrationTests {

	@Test
	void turnsExistingAdministratorsIntoGeneralOnesWithoutLeavingADefault() {
		try (var postgres = new PostgreSQLContainer("postgres:18")) {
			postgres.start();
			var dataSource = new DriverManagerDataSource(
				postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
			var jdbc = new JdbcTemplate(dataSource);
			Flyway.configure().dataSource(dataSource).target("13").load().migrate();
			jdbc.update("""
				insert into admin_allowed_emails(id, email, label, active, created_at, updated_at) values
				(gen_random_uuid(), 'actif@example.invalid', null, true, now(), now()),
				(gen_random_uuid(), 'inactif@example.invalid', null, false, now(), now())
				""");

			Flyway.configure().dataSource(dataSource).target("14").load().migrate();

			assertThat(jdbc.queryForList("select general_admin from admin_allowed_emails", Boolean.class))
				.containsExactly(true, true);
			assertThat(jdbc.queryForList("select email from admin_allowed_emails where active", String.class))
				.containsExactly("actif@example.invalid");
			assertThat(jdbc.queryForObject("select count(*) from admin_section_grants", Long.class)).isZero();
			assertThatThrownBy(() -> jdbc.update("""
				insert into admin_allowed_emails(id, email, label, active, created_at, updated_at)
				values (gen_random_uuid(), 'sans-niveau@example.invalid', null, true, now(), now())
				""")).isInstanceOf(DataIntegrityViolationException.class);
		}
	}
}
