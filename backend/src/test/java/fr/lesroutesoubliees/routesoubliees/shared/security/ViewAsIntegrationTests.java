package fr.lesroutesoubliees.routesoubliees.shared.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import jakarta.persistence.EntityManager;

import fr.lesroutesoubliees.routesoubliees.TestcontainersConfiguration;

@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
@SpringBootTest
@Transactional
class ViewAsIntegrationTests {

	private static final String VIEW_AS = "X-LRO-View-As";
	private static final String GENERAL = "viewas-general@example.invalid";
	private static final String LIMITED = "viewas-limited@example.invalid";
	private static final String PLAYER = "viewas-player@example.invalid";

	@Autowired
	private WebApplicationContext context;

	@Autowired
	private JdbcTemplate jdbc;

	@Autowired
	private EntityManager entities;

	private MockMvc mvc;
	private UUID general;
	private UUID limited;
	private UUID player;

	@BeforeEach
	void setUp() {
		mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
		general = admin(GENERAL, true);
		limited = admin(LIMITED, false);
		jdbc.update("insert into admin_section_grants(admin_id, section) values (?, 'MAP')", limited);
		player = UUID.randomUUID();
		jdbc.update("""
			insert into portal_identities(
				id, cloudflare_subject, normalized_email, access_mode, selected_at, created_at, updated_at
			)
			values (?, 'subject-player', ?, 'GUEST', now(), now(), now())
			""", player, PLAYER);
	}

	@Test
	void showsALimitedAdministratorExactlyTheirOwnRights() throws Exception {
		as(GENERAL, limited, get("/api/admin/me"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.email").value(LIMITED))
			.andExpect(jsonPath("$.general").value(false))
			.andExpect(jsonPath("$.sections", contains("MAP")));
		as(GENERAL, limited, get("/api/admin/map-views")).andExpect(status().isOk());
		as(GENERAL, limited, get("/api/admin/ledger")).andExpect(status().isForbidden());
		as(GENERAL, limited, get("/api/admin/allowed-emails")).andExpect(status().isForbidden());
		as(GENERAL, limited, get("/api/admin/view-as")).andExpect(status().isForbidden());
	}

	@Test
	void showsAPlayerTheirIdentityWithoutAdministration() throws Exception {
		as(GENERAL, player, get("/api/portal/me"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.identity.id").value(player.toString()))
			.andExpect(jsonPath("$.canAccessAdmin").value(false));
		as(GENERAL, player, get("/api/admin/me")).andExpect(status().isForbidden());
	}

	/** Meme pour se designer soi-meme : l'en-tete n'a de sens que pour un administrateur general. */
	@ParameterizedTest
	@ValueSource(strings = { LIMITED, PLAYER })
	void refusesAnyoneWhoIsNotAGeneralAdministrator(String email) throws Exception {
		for (var target : List.of(general, limited, player)) {
			as(email, target, get("/api/portal/me"))
				.andExpect(status().isForbidden())
				.andExpect(header().string("Cache-Control", "no-store"))
				.andExpect(jsonPath("$.code").value("view-as-refused"));
		}
	}

	@Test
	void stopsAsSoonAsTheRealAccountLosesItsRights() throws Exception {
		as(GENERAL, player, get("/api/portal/me")).andExpect(status().isOk());

		jdbc.update("update admin_allowed_emails set active = false where id = ?", general);
		entities.clear();

		as(GENERAL, player, get("/api/portal/me")).andExpect(status().isForbidden());
	}

	/** Un repli sur le vrai compte ferait ecrire sous un autre nom que celui affiche. */
	@ParameterizedTest
	@ValueSource(strings = { "99999999-9999-9999-9999-999999999999", "pas-un-identifiant", "", GENERAL })
	void neverFallsBackToTheRealAccount(String target) throws Exception {
		mvc.perform(get("/api/admin/me").header(VIEW_AS, target).with(authentication(identity(GENERAL))))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.code").value("view-as-refused"));
	}

	@Test
	void requiresAnAuthenticatedAccountAndKeepsCsrfProtection() throws Exception {
		mvc.perform(get("/api/portal/me").header(VIEW_AS, player)).andExpect(status().isUnauthorized());
		mvc.perform(post("/api/admin/map-markers").header(VIEW_AS, limited).with(authentication(identity(GENERAL)))
				.contentType(MediaType.APPLICATION_JSON).content("{}"))
			.andExpect(status().isForbidden());
	}

	@Test
	void recordsBothAccountsForAnActionMadeInAnothersPlace() throws Exception {
		var other = admin("viewas-other@example.invalid", true);

		as(GENERAL, other, post("/api/admin/allowed-emails").with(csrf()).contentType(MediaType.APPLICATION_JSON)
				.content("{\"email\": \"viewas-new@example.invalid\", \"label\": null, \"general\": true, \"sections\": []}"))
			.andExpect(status().is2xxSuccessful());

		assertThat(lastAudit("viewas-other@example.invalid")).isEqualTo("ADMIN_ALLOWED_EMAIL_CREATED by " + GENERAL);
		mvc.perform(get("/api/admin/audit-logs").with(authentication(identity(GENERAL))))
			.andExpect(jsonPath("$[0].actorEmail").value("viewas-other@example.invalid"))
			.andExpect(jsonPath("$[0].impersonatedBy").value(GENERAL));
	}

	@Test
	void listsEveryoneElseAndRecordsTheStart() throws Exception {
		mvc.perform(get("/api/admin/view-as").with(authentication(identity(GENERAL))))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", "no-store"))
			.andExpect(jsonPath("$[*].email", not(hasItem(GENERAL))))
			.andExpect(jsonPath("$[?(@.email == '%s')].adminLevel".formatted(LIMITED), contains("LIMITED")))
			.andExpect(jsonPath("$[?(@.email == '%s')].adminLevel".formatted(PLAYER), contains("NONE")))
			.andExpect(jsonPath("$[?(@.email == '%s')].accessMode".formatted(PLAYER), contains("GUEST")))
			.andExpect(jsonPath("$[*].subject").doesNotExist());

		mvc.perform(post("/api/admin/view-as").with(authentication(identity(GENERAL))).with(csrf())
				.contentType(MediaType.APPLICATION_JSON).content("{\"personId\": \"%s\"}".formatted(player)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.id").value(player.toString()));
		assertThat(lastAudit(GENERAL)).isEqualTo("VIEW_AS_STARTED by null");
	}

	/** L'identite portail nait pendant l'essai, puis revient a la personne lors de sa vraie visite. */
	@Test
	void leavesTheIdentityToItsOwnerOnTheirFirstRealVisit() throws Exception {
		as(GENERAL, limited, get("/api/portal/me")).andExpect(status().isOk());
		as(GENERAL, limited, get("/api/portal/me")).andExpect(status().isOk());
		var created = jdbc.queryForObject(
			"select id from portal_identities where normalized_email = ?", UUID.class, LIMITED);

		mvc.perform(get("/api/portal/me").with(authentication(identity(LIMITED))))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.identity.id").value(created.toString()));
		as(GENERAL, limited, get("/api/portal/me")).andExpect(jsonPath("$.identity.id").value(created.toString()));
	}

	@Test
	void neverPublishesNorRemovesAnotherPersonsPosition() throws Exception {
		var body = """
			{"latitude": 46.0, "longitude": -1.0, "accuracyM": 5.0, "observedAt": "%s"}
			""".formatted(OffsetDateTime.now(ZoneOffset.UTC));

		as(GENERAL, player, get("/api/radar/snapshot")).andExpect(status().isOk());
		as(GENERAL, player, put("/api/radar/me/location").with(csrf())
				.contentType(MediaType.APPLICATION_JSON).content(body))
			.andExpect(status().isForbidden());
		as(GENERAL, player, delete("/api/radar/me/location").with(csrf())).andExpect(status().isForbidden());
		as(GENERAL, player, get("/api/radar/snapshot"))
			.andExpect(jsonPath("$.participants[?(@.identityId == '%s')]".formatted(player)).isEmpty());
	}

	private ResultActions as(String realEmail, UUID target, MockHttpServletRequestBuilder request) throws Exception {
		return mvc.perform(request.header(VIEW_AS, target).with(authentication(identity(realEmail))));
	}

	private UsernamePasswordAuthenticationToken identity(String email) {
		var authorities = email.equals(PLAYER)
			? List.of(new SimpleGrantedAuthority("ROLE_USER"))
			: List.of(new SimpleGrantedAuthority("ROLE_USER"), new SimpleGrantedAuthority("ROLE_ADMIN"));
		return new UsernamePasswordAuthenticationToken(
			new CloudflareAccessPrincipal("subject-" + email, email), null, authorities);
	}

	private UUID admin(String email, boolean isGeneral) {
		var id = UUID.randomUUID();
		jdbc.update("""
			insert into admin_allowed_emails(id, email, label, active, general_admin, created_at, updated_at)
			values (?, ?, 'Test', true, ?, now(), now())
			""", id, email, isGeneral);
		return id;
	}

	private String lastAudit(String actorEmail) {
		return jdbc.queryForObject("""
			select action || ' by ' || coalesce(impersonated_by, 'null')
			from audit_logs where actor_email = ? order by created_at desc limit 1
			""", String.class, actorEmail);
	}
}
