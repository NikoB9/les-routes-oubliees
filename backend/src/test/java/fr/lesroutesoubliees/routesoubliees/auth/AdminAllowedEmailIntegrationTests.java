package fr.lesroutesoubliees.routesoubliees.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.empty;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import fr.lesroutesoubliees.routesoubliees.TestcontainersConfiguration;

@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
@SpringBootTest
@Transactional
class AdminAllowedEmailIntegrationTests {

	@Autowired
	private WebApplicationContext context;

	@Autowired
	private ObjectMapper objectMapper;

	@Autowired
	private AdminAllowedEmailRepository allowedEmails;

	private MockMvc mvc;

	@BeforeEach
	void setUp() {
		allowedEmails.findAllByOrderByCreatedAtDesc().stream()
			.filter((email) -> email.email().startsWith("lot9-"))
			.forEach(allowedEmails::delete);
		if (allowedEmails.countByActiveTrueAndGeneralAdminTrue() == 0) {
			allowedEmails.save(new AdminAllowedEmail("admin@example.invalid", "Test admin", AdminAccess.GENERAL));
		}
		mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
	}

	@Test
	void requiresAuthenticationForAllowedEmailList() throws Exception {
		mvc.perform(get("/api/admin/allowed-emails"))
			.andExpect(status().isUnauthorized());
	}

	@Test
	void createsUpdatesAndListsAllowedEmails() throws Exception {
		var email = "Lot9-" + UUID.randomUUID() + "@example.invalid";

		var result = mvc.perform(post("/api/admin/allowed-emails")
				.with(user("admin@example.invalid").roles("ADMIN"))
				.with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
					{
					  "email": "%s",
					  "label": "Responsable",
					  "general": false,
					  "sections": ["LEDGER", "HOME"]
					}
					""".formatted(email)))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.email").value(email.toLowerCase()))
			.andExpect(jsonPath("$.active").value(true))
			.andExpect(jsonPath("$.general").value(false))
			.andExpect(jsonPath("$.sections", contains("HOME", "LEDGER")))
			.andReturn();

		var id = idFrom(result);

		mvc.perform(get("/api/admin/audit-logs").with(user("admin@example.invalid").roles("ADMIN")))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$[0].action").value("ADMIN_ALLOWED_EMAIL_CREATED"))
			.andExpect(jsonPath("$[0].entityType").value("ADMIN_ALLOWED_EMAIL"))
			.andExpect(jsonPath("$[0].actorEmail").value("admin@example.invalid"))
			.andExpect(jsonPath("$[0].summary").value("Email administrateur ajouté : accès limité (HOME, LEDGER)"));

		mvc.perform(put("/api/admin/allowed-emails/" + id)
				.with(user("admin@example.invalid").roles("ADMIN"))
				.with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
					{
					  "label": "Responsable secondaire",
					  "active": false,
					  "general": false,
					  "sections": ["MAP", "HOME"],
					  "expectedUpdatedAt": "%s"
					}
					""".formatted(versionOf(email))))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.label").value("Responsable secondaire"))
			.andExpect(jsonPath("$.active").value(false))
			.andExpect(jsonPath("$.sections", contains("HOME", "MAP")));

		mvc.perform(get("/api/admin/allowed-emails").with(user("admin@example.invalid").roles("ADMIN")))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$", not(empty())))
			.andExpect(jsonPath("$[?(@.id == '%s')].sections[*]".formatted(id), contains("HOME", "MAP")));
	}

	@Test
	void refusesToDeactivateDemoteOrDeleteTheLastActiveGeneralAdministrator() throws Exception {
		// Un administrateur limite actif et un general inactif ne comptent ni l'un ni l'autre.
		allowedEmails.findAllByOrderByCreatedAtDesc().stream()
			.filter((email) -> !email.email().equals("admin@example.invalid"))
			.forEach((email) -> email.update(email.label(), false, AdminAccess.GENERAL));
		allowedEmails.save(new AdminAllowedEmail("lot9-limited@example.invalid", "Limité",
			new AdminAccess(false, Set.of(AdminSection.HOME))));
		var id = allowedEmails.findByEmail("admin@example.invalid").orElseThrow().id();

		mvc.perform(put("/api/admin/allowed-emails/" + id)
				.with(user("admin@example.invalid").roles("ADMIN"))
				.with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
					{
					  "label": "Bootstrap admin",
					  "active": false,
					  "general": true,
					  "sections": [],
					  "expectedUpdatedAt": "%s"
					}
					""".formatted(versionOf("admin@example.invalid"))))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.detail", containsString("dernier administrateur général")));

		mvc.perform(put("/api/admin/allowed-emails/" + id)
				.with(user("admin@example.invalid").roles("ADMIN"))
				.with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
					{
					  "label": "Bootstrap admin",
					  "active": true,
					  "general": false,
					  "sections": ["HOME"],
					  "expectedUpdatedAt": "%s"
					}
					""".formatted(versionOf("admin@example.invalid"))))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.detail", containsString("dernier administrateur général")));

		mvc.perform(delete("/api/admin/allowed-emails/" + id)
				.with(user("admin@example.invalid").roles("ADMIN"))
				.with(csrf()))
			.andExpect(status().isConflict());

		mvc.perform(get("/api/admin/me").with(user("admin@example.invalid").roles("ADMIN")))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.general").value(true));
	}

	@Test
	void letsAGeneralAdministratorStepDownWhenAnotherOneRemains() throws Exception {
		var other = allowedEmails.save(new AdminAllowedEmail("lot9-general@example.invalid", "Second", AdminAccess.GENERAL));

		mvc.perform(put("/api/admin/allowed-emails/" + other.id())
				.with(user("admin@example.invalid").roles("ADMIN"))
				.with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
					{"label": "Second", "active": true, "general": false, "sections": ["RADAR"], "expectedUpdatedAt": "%s"}
					""".formatted(other.updatedAt())))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.general").value(false))
			.andExpect(jsonPath("$.sections", contains("RADAR")));

		mvc.perform(delete("/api/admin/allowed-emails/" + other.id())
				.with(user("admin@example.invalid").roles("ADMIN"))
				.with(csrf()))
			.andExpect(status().isNoContent());
	}

	/** Sans ce refus, un ecran perime rendrait un onglet qui vient d'etre retire. */
	@Test
	void refusesAnUpdateBasedOnAnOutdatedVersion() throws Exception {
		var target = allowedEmails.save(new AdminAllowedEmail("lot9-stale@example.invalid", "Cible",
			new AdminAccess(false, Set.of(AdminSection.HOME))));

		mvc.perform(put("/api/admin/allowed-emails/" + target.id())
				.with(user("admin@example.invalid").roles("ADMIN"))
				.with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
					{"label": "Cible", "active": true, "general": false, "sections": ["HOME", "MAP"], "expectedUpdatedAt": "%s"}
					""".formatted(target.updatedAt().minusSeconds(1))))
			.andExpect(status().isConflict());
		assertThat(target.access().sections()).containsExactly(AdminSection.HOME);
	}

	private String versionOf(String email) {
		return allowedEmails.findByEmail(email.toLowerCase()).orElseThrow().updatedAt().toString();
	}

	/** Un client reste sur l'ancien contrat ne doit jamais retrograder ni promouvoir en silence. */
	@ParameterizedTest
	@ValueSource(strings = {
		"",
		", \"sections\": [\"HOME\"]",
		", \"general\": false",
		", \"general\": true",
		", \"general\": null, \"sections\": [\"HOME\"]",
		", \"general\": false, \"sections\": null",
		", \"general\": false, \"sections\": []",
		", \"general\": false, \"sections\": [null]",
		", \"general\": false, \"sections\": [\"DASHBOARD\"]",
		", \"general\": true, \"sections\": [\"HOME\"]"
	})
	void refusesAnIncompleteOrIncoherentAccessLevel(String access) throws Exception {
		var target = allowedEmails.save(new AdminAllowedEmail("lot9-target@example.invalid", "Cible", AdminAccess.GENERAL));

		mvc.perform(put("/api/admin/allowed-emails/" + target.id())
				.with(user("admin@example.invalid").roles("ADMIN"))
				.with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"label\": \"Cible\", \"active\": true, \"expectedUpdatedAt\": \"%s\"%s}"
					.formatted(target.updatedAt(), access)))
			.andExpect(status().isBadRequest());
		mvc.perform(post("/api/admin/allowed-emails")
				.with(user("admin@example.invalid").roles("ADMIN"))
				.with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"email\": \"lot9-new@example.invalid\", \"label\": null%s}".formatted(access)))
			.andExpect(status().isBadRequest());

		mvc.perform(get("/api/admin/me").with(user("lot9-target@example.invalid").roles("ADMIN")))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.general").value(true));
		assertThat(allowedEmails.existsByEmail("lot9-new@example.invalid")).isFalse();
	}

	@Test
	void exposesDashboardAndAuditOnlyToAdministrators() throws Exception {
		mvc.perform(get("/api/admin/dashboard"))
			.andExpect(status().isUnauthorized());

		mvc.perform(get("/api/admin/dashboard").with(user("player@example.invalid").roles("USER")))
			.andExpect(status().isForbidden());

		mvc.perform(get("/api/admin/dashboard").with(user("admin@example.invalid").roles("ADMIN")))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.visibleQuestCount").exists())
			.andExpect(jsonPath("$.latestAuditLogs").isArray());

		mvc.perform(get("/api/admin/audit-logs").with(user("admin@example.invalid").roles("ADMIN")))
			.andExpect(status().isOk());
	}

	private String idFrom(MvcResult result) throws Exception {
		JsonNode node = objectMapper.readTree(result.getResponse().getContentAsString());
		return node.get("id").asString();
	}
}
