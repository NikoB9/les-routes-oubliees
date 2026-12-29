package fr.lesroutesoubliees.routesoubliees.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.empty;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Arrays;
import java.util.EnumSet;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.UserRequestPostProcessor;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import fr.lesroutesoubliees.routesoubliees.TestcontainersConfiguration;

@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
@SpringBootTest
@Transactional
class AdminSectionAccessIntegrationTests {

	private static final String GENERAL = "admin@example.invalid";
	private static final String LIMITED = "limited-admin@example.invalid";

	private static final Set<AdminSection> GENERAL_ONLY = Set.of();
	private static final Set<AdminSection> EVERY_ADMIN = EnumSet.allOf(AdminSection.class);
	private static final Set<AdminSection> MEDIA_READERS = EnumSet.of(AdminSection.MEDIA, AdminSection.NOTEBOOK,
		AdminSection.HOME, AdminSection.GROUP, AdminSection.MAP, AdminSection.SETTINGS, AdminSection.RADAR);

	/** Sections qui ouvrent chaque point d'entree. Une route absente de cette table fait echouer la suite. */
	private static final Map<String, Set<AdminSection>> EXPECTED = Map.ofEntries(
		Map.entry("GET /api/admin/me", EVERY_ADMIN),
		Map.entry("GET /api/admin/dashboard", GENERAL_ONLY),
		Map.entry("GET /api/admin/allowed-emails", GENERAL_ONLY),
		Map.entry("POST /api/admin/allowed-emails", GENERAL_ONLY),
		Map.entry("PUT /api/admin/allowed-emails/{id}", GENERAL_ONLY),
		Map.entry("DELETE /api/admin/allowed-emails/{id}", GENERAL_ONLY),
		Map.entry("GET /api/admin/audit-logs", Set.of(AdminSection.AUDIT)),
		Map.entry("GET /api/admin/adventurers", Set.of(AdminSection.ADVENTURERS, AdminSection.PORTAL)),
		Map.entry("POST /api/admin/adventurers", Set.of(AdminSection.ADVENTURERS)),
		Map.entry("PUT /api/admin/adventurers/{id}", Set.of(AdminSection.ADVENTURERS)),
		Map.entry("PUT /api/admin/adventurers/reorder", Set.of(AdminSection.ADVENTURERS)),
		Map.entry("DELETE /api/admin/adventurers/{id}", Set.of(AdminSection.ADVENTURERS)),
		Map.entry("GET /api/admin/group", Set.of(AdminSection.GROUP)),
		Map.entry("PUT /api/admin/group", Set.of(AdminSection.GROUP)),
		Map.entry("GET /api/admin/home/messages", Set.of(AdminSection.HOME)),
		Map.entry("POST /api/admin/home/messages", Set.of(AdminSection.HOME)),
		Map.entry("PUT /api/admin/home/messages/{id}", Set.of(AdminSection.HOME)),
		Map.entry("POST /api/admin/home/messages/{id}/activate", Set.of(AdminSection.HOME)),
		Map.entry("DELETE /api/admin/home/messages/{id}", Set.of(AdminSection.HOME)),
		Map.entry("GET /api/admin/view-as", GENERAL_ONLY),
		Map.entry("POST /api/admin/view-as", GENERAL_ONLY),
		Map.entry("POST /api/admin/ledger/repayments/{id}/acceptance", Set.of(AdminSection.LEDGER)),
		Map.entry("DELETE /api/admin/ledger/repayments/{id}", Set.of(AdminSection.LEDGER)),
		Map.entry("GET /api/admin/ledger", Set.of(AdminSection.LEDGER)),
		Map.entry("POST /api/admin/ledger/expenses", Set.of(AdminSection.LEDGER)),
		Map.entry("PUT /api/admin/ledger/expenses/{id}", Set.of(AdminSection.LEDGER)),
		Map.entry("DELETE /api/admin/ledger/expenses/{id}", Set.of(AdminSection.LEDGER)),
		Map.entry("POST /api/admin/ledger/settlements", Set.of(AdminSection.LEDGER)),
		Map.entry("DELETE /api/admin/ledger/settlements/{id}", Set.of(AdminSection.LEDGER)),
		Map.entry("POST /api/admin/ledger/participants", Set.of(AdminSection.LEDGER)),
		Map.entry("PUT /api/admin/ledger/participants/{id}", Set.of(AdminSection.LEDGER)),
		Map.entry("DELETE /api/admin/ledger/participants/{id}", Set.of(AdminSection.LEDGER)),
		Map.entry("GET /api/admin/map-views", Set.of(AdminSection.MAP)),
		Map.entry("POST /api/admin/map-views", Set.of(AdminSection.MAP)),
		Map.entry("GET /api/admin/map-views/{id}", Set.of(AdminSection.MAP)),
		Map.entry("PUT /api/admin/map-views/{id}", Set.of(AdminSection.MAP)),
		Map.entry("POST /api/admin/map-views/{id}/activate", Set.of(AdminSection.MAP)),
		Map.entry("DELETE /api/admin/map-views/{id}", Set.of(AdminSection.MAP)),
		Map.entry("GET /api/admin/map-markers", Set.of(AdminSection.MAP)),
		Map.entry("POST /api/admin/map-markers", Set.of(AdminSection.MAP)),
		Map.entry("PUT /api/admin/map-markers/{id}", Set.of(AdminSection.MAP)),
		Map.entry("DELETE /api/admin/map-markers/{id}", Set.of(AdminSection.MAP)),
		Map.entry("GET /api/admin/map-preview", Set.of(AdminSection.MAP)),
		Map.entry("GET /api/admin/media", MEDIA_READERS),
		Map.entry("POST /api/admin/media", Set.of(AdminSection.MEDIA)),
		Map.entry("DELETE /api/admin/media/{id}", Set.of(AdminSection.MEDIA)),
		Map.entry("GET /api/admin/portal-identities", Set.of(AdminSection.PORTAL)),
		Map.entry("PUT /api/admin/portal-identities/{id}/assignment", Set.of(AdminSection.PORTAL)),
		Map.entry("GET /api/admin/quest-tabs", Set.of(AdminSection.NOTEBOOK)),
		Map.entry("GET /api/admin/quest-tabs/{code}", Set.of(AdminSection.NOTEBOOK)),
		Map.entry("PUT /api/admin/quest-tabs/{code}", Set.of(AdminSection.NOTEBOOK)),
		Map.entry("POST /api/admin/quest-tabs/preview", Set.of(AdminSection.NOTEBOOK)),
		Map.entry("POST /api/admin/quest-tabs/{code}/publish", Set.of(AdminSection.NOTEBOOK)),
		Map.entry("POST /api/admin/quest-tabs/{code}/hide", Set.of(AdminSection.NOTEBOOK)),
		Map.entry("POST /api/admin/quest-tabs/{code}/archive", Set.of(AdminSection.NOTEBOOK)),
		Map.entry("GET /api/admin/quest-tabs/{code}/documents", Set.of(AdminSection.NOTEBOOK)),
		Map.entry("POST /api/admin/quest-tabs/{code}/documents", Set.of(AdminSection.NOTEBOOK)),
		Map.entry("GET /api/admin/quest-tabs/{code}/documents/{id}/content", Set.of(AdminSection.NOTEBOOK)),
		Map.entry("DELETE /api/admin/quest-tabs/{code}/documents/{id}", Set.of(AdminSection.NOTEBOOK)),
		Map.entry("GET /api/admin/radar/points", Set.of(AdminSection.RADAR)),
		Map.entry("POST /api/admin/radar/points/import-carte", Set.of(AdminSection.RADAR)),
		Map.entry("PUT /api/admin/radar/points/{id}", Set.of(AdminSection.RADAR)),
		Map.entry("DELETE /api/admin/radar/points/{id}", Set.of(AdminSection.RADAR)),
		Map.entry("GET /api/admin/radar/settings", Set.of(AdminSection.RADAR)),
		Map.entry("PUT /api/admin/radar/settings", Set.of(AdminSection.RADAR)),
		Map.entry("GET /api/admin/settings", Set.of(AdminSection.SETTINGS, AdminSection.HOME)),
		Map.entry("PUT /api/admin/settings", Set.of(AdminSection.SETTINGS)));

	@Autowired
	private WebApplicationContext context;

	@Autowired
	private RequestMappingHandlerMapping requestMappingHandlerMapping;

	@Autowired
	private AdminAllowlistInterceptor interceptor;

	@Autowired
	private AdminAllowedEmailRepository allowedEmails;

	private MockMvc mvc;

	@BeforeEach
	void setUp() {
		mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
	}

	@AfterEach
	void clearIdentity() {
		SecurityContextHolder.clearContext();
	}

	/**
	 * Interroge l'intercepteur pour chaque route enregistree et chaque section : le resultat
	 * observe, et non l'annotation lue, est compare a la table attendue.
	 */
	@Test
	void opensEachAdministrationRouteToTheExpectedSectionsOnly() throws Exception {
		var actual = new TreeMap<String, Set<AdminSection>>();
		for (var section : AdminSection.values()) {
			limitedAdmin(section.name().toLowerCase() + "@example.invalid", section);
		}
		for (var route : requestMappingHandlerMapping.getHandlerMethods().entrySet()) {
			for (var path : route.getKey().getPatternValues()) {
				if (!path.startsWith("/api/admin")) {
					continue;
				}
				var methods = route.getKey().getMethodsCondition().getMethods();
				assertThat(methods).as("%s doit declarer sa methode HTTP", path).isNotEmpty();
				var opening = EnumSet.noneOf(AdminSection.class);
				for (var section : AdminSection.values()) {
					if (passes(section.name().toLowerCase() + "@example.invalid", route.getValue())) {
						opening.add(section);
					}
				}
				assertThat(passes(GENERAL, route.getValue())).as("%s pour un general", path).isTrue();
				assertThat(passes("inconnu@example.invalid", route.getValue())).as("%s pour un inconnu", path).isFalse();
				methods.forEach((method) -> actual.put(method + " " + path, opening));
			}
		}

		assertThat(actual).containsExactlyInAnyOrderEntriesOf(EXPECTED);
	}

	@Test
	void describesTheAccessLevelOfTheCurrentAdministrator() throws Exception {
		limitedAdmin(LIMITED, AdminSection.RADAR, AdminSection.HOME);

		mvc.perform(get("/api/admin/me").with(admin(LIMITED)))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", "no-store"))
			.andExpect(jsonPath("$.authenticated").value(true))
			.andExpect(jsonPath("$.email").value(LIMITED))
			.andExpect(jsonPath("$.general").value(false))
			.andExpect(jsonPath("$.sections", contains("RADAR", "HOME")));
		mvc.perform(get("/api/admin/me").with(admin(GENERAL)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.general").value(true))
			.andExpect(jsonPath("$.sections", empty()));
	}

	@ParameterizedTest
	@CsvSource({
		"NOTEBOOK, /api/admin/quest-tabs",
		"MEDIA, /api/admin/media",
		"AUDIT, /api/admin/audit-logs",
		"RADAR, /api/admin/radar/points",
		"RADAR, /api/admin/radar/settings",
		"PORTAL, /api/admin/portal-identities",
		"HOME, /api/admin/home/messages",
		"GROUP, /api/admin/group",
		"ADVENTURERS, /api/admin/adventurers",
		"MAP, /api/admin/map-views",
		"LEDGER, /api/admin/ledger",
		"SETTINGS, /api/admin/settings",
		"NOTEBOOK, /api/admin/media",
		"HOME, /api/admin/media",
		"GROUP, /api/admin/media",
		"MAP, /api/admin/media",
		"SETTINGS, /api/admin/media",
		"RADAR, /api/admin/media",
		"PORTAL, /api/admin/adventurers",
		"HOME, /api/admin/settings"
	})
	void letsALimitedAdministratorReadWhatItsSectionNeeds(AdminSection section, String path) throws Exception {
		limitedAdmin(LIMITED, section);

		mvc.perform(get(path).with(admin(LIMITED))).andExpect(status().isOk());
		mvc.perform(get("/api/admin/dashboard").with(admin(LIMITED))).andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/allowed-emails").with(admin(LIMITED))).andExpect(status().isForbidden());
	}

	@Test
	void refusesTheOtherSectionsAndUnknownPaths() throws Exception {
		limitedAdmin(LIMITED, AdminSection.LEDGER);

		for (var path : new String[] { "quest-tabs", "media", "audit-logs", "radar/points", "radar/settings",
			"portal-identities", "home/messages", "group", "adventurers", "map-views", "settings", "inconnu" }) {
			mvc.perform(get("/api/admin/" + path).with(admin(LIMITED))).andExpect(status().isForbidden());
		}
	}

	/** Une lecture partagee n'ouvre jamais l'ecriture de la ressource lue. */
	@Test
	void refusesWritesOnSharedResources() throws Exception {
		limitedAdmin(LIMITED, AdminSection.HOME, AdminSection.PORTAL);

		mvc.perform(put("/api/admin/settings").with(admin(LIMITED)).with(csrf())
			.contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isForbidden());
		mvc.perform(multipart("/api/admin/media").file("file", new byte[] { 1 }).param("altText", "x")
			.with(admin(LIMITED)).with(csrf())).andExpect(status().isForbidden());
		mvc.perform(delete("/api/admin/media/" + UUID.randomUUID()).with(admin(LIMITED)).with(csrf()))
			.andExpect(status().isForbidden());
		mvc.perform(post("/api/admin/adventurers").with(admin(LIMITED)).with(csrf())
			.contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isForbidden());
		mvc.perform(delete("/api/admin/adventurers/" + UUID.randomUUID()).with(admin(LIMITED)).with(csrf()))
			.andExpect(status().isForbidden());
	}

	@Test
	void appliesARevocationToTheVeryNextRequest() throws Exception {
		var limited = limitedAdmin(LIMITED, AdminSection.HOME, AdminSection.MAP);
		mvc.perform(get("/api/admin/map-views").with(admin(LIMITED))).andExpect(status().isOk());

		updateByGeneral(limited, true, "HOME");
		mvc.perform(get("/api/admin/map-views").with(admin(LIMITED))).andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/home/messages").with(admin(LIMITED))).andExpect(status().isOk());

		updateByGeneral(limited, false, "HOME");
		mvc.perform(get("/api/admin/home/messages").with(admin(LIMITED))).andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/me").with(admin(LIMITED))).andExpect(status().isForbidden());
	}

	@Test
	void preventsALimitedAdministratorFromRaisingAnyone() throws Exception {
		var limited = limitedAdmin(LIMITED, AdminSection.values());
		var promotion = """
			{"label": "Moi", "active": true, "general": true, "sections": []}
			""";

		mvc.perform(put("/api/admin/allowed-emails/" + limited.id()).with(admin(LIMITED)).with(csrf())
			.contentType(MediaType.APPLICATION_JSON).content(promotion)).andExpect(status().isForbidden());
		mvc.perform(post("/api/admin/allowed-emails").with(admin(LIMITED)).with(csrf())
			.contentType(MediaType.APPLICATION_JSON).content("""
				{"email": "complice@example.invalid", "label": null, "general": true, "sections": []}
				""")).andExpect(status().isForbidden());

		mvc.perform(get("/api/admin/me").with(admin(LIMITED))).andExpect(jsonPath("$.general").value(false));
		assertThat(allowedEmails.existsByEmail("complice@example.invalid")).isFalse();
	}

	private void updateByGeneral(AdminAllowedEmail target, boolean active, String section) throws Exception {
		mvc.perform(put("/api/admin/allowed-emails/" + target.id()).with(admin(GENERAL)).with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
					{"label": "Limité", "active": %s, "general": false, "sections": ["%s"], "expectedUpdatedAt": "%s"}
					""".formatted(active, section, allowedEmails.findByEmail(target.email()).orElseThrow().updatedAt())))
			.andExpect(status().isOk());
	}

	private boolean passes(String email, Object handler) throws Exception {
		SecurityContextHolder.getContext()
			.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(email, null, Set.of()));
		return interceptor.preHandle(new MockHttpServletRequest(), new MockHttpServletResponse(), handler);
	}

	private AdminAllowedEmail limitedAdmin(String email, AdminSection... sections) {
		return allowedEmails.saveAndFlush(
			new AdminAllowedEmail(email, "Limité", new AdminAccess(false, Set.copyOf(Arrays.asList(sections)))));
	}

	private UserRequestPostProcessor admin(String email) {
		return user(email).roles("USER", "ADMIN");
	}
}
