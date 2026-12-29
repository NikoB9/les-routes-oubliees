package fr.lesroutesoubliees.routesoubliees.ledger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.context.WebApplicationContext;

import tools.jackson.databind.ObjectMapper;

import fr.lesroutesoubliees.routesoubliees.TestcontainersConfiguration;
import fr.lesroutesoubliees.routesoubliees.shared.security.CloudflareAccessPrincipal;

/**
 * Volontairement sans {@code @Transactional} : l'isolation des lectures, les contraintes et les
 * verrous ne se verifient qu'avec de vraies transactions.
 */
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
@SpringBootTest
class LedgerIntegrationTests {

	private static final String ALINE = "30000000-0000-0000-0000-000000000001";
	private static final String UNKNOWN = "99999999-9999-9999-9999-999999999999";

	@Autowired
	private WebApplicationContext context;

	@Autowired
	private JdbcTemplate jdbc;

	@Autowired
	private ObjectMapper json;

	@Autowired
	private PlatformTransactionManager transactions;

	private MockMvc mvc;
	private String aline;
	private String malo;
	private String hidden;
	private String guide;

	@BeforeEach
	void setUp() throws Exception {
		mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
		cleanUp();
		aline = participantOf("Aline des Brumes");
		malo = participantOf("Malo Fer-de-Clef");
		hidden = participantOf("Personnage masqué");
		write(post("/api/admin/ledger/participants"), "{\"name\": \"  Le guide  \"}").andExpect(status().isOk());
		guide = jdbc.queryForObject(
			"select id from ledger_participants where external_name = 'Le guide'", UUID.class).toString();
	}

	@AfterEach
	void cleanUp() {
		jdbc.update("delete from ledger_expenses");
		jdbc.update("delete from ledger_settlements");
		jdbc.update("delete from ledger_repayments");
		jdbc.update("delete from portal_identities where normalized_email like 'ledger-test-%'");
		jdbc.update("delete from ledger_participants where adventurer_id is null");
		jdbc.update("""
			delete from ledger_participants where adventurer_id in (select id from adventurers where name like 'Compta %')
			""");
		jdbc.update("delete from adventurers where name like 'Compta %'");
	}

	@Test
	void listsAdventurersThenExternalParticipants() throws Exception {
		mvc.perform(get("/api/admin/ledger").with(user("admin@example.invalid").roles("USER", "ADMIN")))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", "no-store"))
			.andExpect(jsonPath("$.totalCents").value(0))
			.andExpect(jsonPath("$.balances", empty()))
			.andExpect(jsonPath("$.transfers", empty()))
			.andExpect(jsonPath("$.expenses", empty()))
			.andExpect(jsonPath("$.settlements", empty()))
			.andExpect(jsonPath("$.participants[*].id", contains(aline, malo, hidden, guide)))
			.andExpect(jsonPath("$.participants[*].name", contains("Aline des Brumes", "Malo Fer-de-Clef", "Personnage masqué", "Le guide")))
			.andExpect(jsonPath("$.participants[0].adventurerId").value(ALINE))
			.andExpect(jsonPath("$.participants[3].adventurerId").isEmpty())
			.andExpect(jsonPath("$.participants[*].hidden", contains(false, false, true, false)))
			.andExpect(jsonPath("$.participants[*].removable", contains(false, false, false, true)));
	}

	@Test
	void returnsTheWholeLedgerAfterEachExpenseWrite() throws Exception {
		// Les beneficiaires sont envoyes a l'envers : l'ordre du carnet decide du centime restant.
		write(post("/api/admin/ledger/expenses"), expense("Auberge", 1000, aline, "EQUAL",
				split(guide, null, null), split(malo, null, null), split(aline, null, null)))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", "no-store"))
			.andExpect(jsonPath("$.totalCents").value(1000))
			.andExpect(jsonPath("$.expenses", hasSize(1)))
			.andExpect(jsonPath("$.expenses[0].label").value("Auberge"))
			.andExpect(jsonPath("$.expenses[0].amountCents").value(1000))
			.andExpect(jsonPath("$.expenses[0].paidBy.participantId").value(aline))
			.andExpect(jsonPath("$.expenses[0].paidBy.name").value("Aline des Brumes"))
			.andExpect(jsonPath("$.expenses[0].spentOn").value("2026-12-29"))
			.andExpect(jsonPath("$.expenses[0].splitMode").value("EQUAL"))
			.andExpect(jsonPath("$.expenses[0].splits[*].participantId", contains(aline, malo, guide)))
			.andExpect(jsonPath("$.expenses[0].splits[*].owedCents", contains(334, 333, 333)))
			.andExpect(jsonPath("$.expenses[0].splits[0].shares").isEmpty())
			.andExpect(jsonPath("$.balances[*].balanceCents", contains(666, -333, -333)))
			.andExpect(jsonPath("$.balances[0].paidCents").value(1000))
			.andExpect(jsonPath("$.balances[0].owedCents").value(334))
			.andExpect(jsonPath("$.transfers", hasSize(2)))
			.andExpect(jsonPath("$.transfers[0].from.name").value("Malo Fer-de-Clef"))
			.andExpect(jsonPath("$.transfers[0].to.participantId").value(aline))
			.andExpect(jsonPath("$.transfers[0].amountCents").value(333))
			.andExpect(jsonPath("$.participants[3].removable").value(false));
		var id = onlyId("ledger_expenses");

		var firstVersion = expenseVersion();
		write(put("/api/admin/ledger/expenses/" + id), update(firstVersion, expense("Auberge et repas", 1000, malo, "SHARES",
				split(aline, 3, null), split(guide, 1, null))))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.expenses", hasSize(1)))
			.andExpect(jsonPath("$.expenses[0].id").value(id))
			.andExpect(jsonPath("$.expenses[0].label").value("Auberge et repas"))
			.andExpect(jsonPath("$.expenses[0].splits[*].shares", contains(3, 1)))
			.andExpect(jsonPath("$.expenses[0].splits[*].owedCents", contains(750, 250)))
			.andExpect(jsonPath("$.balances[*].balanceCents", contains(-750, 1000, -250)));

		// Un ecran reste sur la premiere version ne doit pas annuler la modification.
		write(put("/api/admin/ledger/expenses/" + id), update(firstVersion, expense("Auberge", 3000, aline, "EQUAL",
				split(malo, null, null))))
			.andExpect(status().isConflict());
		mvc.perform(get("/api/admin/ledger").with(user("admin@example.invalid").roles("USER", "ADMIN")))
			.andExpect(jsonPath("$.expenses[0].label").value("Auberge et repas"))
			.andExpect(jsonPath("$.expenses[0].splits[*].owedCents", contains(750, 250)));

		write(put("/api/admin/ledger/expenses/" + id), update(expenseVersion(), expense("Auberge", 1000, malo, "AMOUNTS",
				split(aline, null, 1000), split(guide, null, 0))))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.expenses[0].splits[*].owedCents", contains(1000, 0)))
			.andExpect(jsonPath("$.balances", hasSize(3)))
			.andExpect(jsonPath("$.transfers", hasSize(1)));

		write(delete("/api/admin/ledger/expenses/" + id), null)
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.totalCents").value(0))
			.andExpect(jsonPath("$.expenses", empty()))
			.andExpect(jsonPath("$.balances", empty()));
		assertThat(jdbc.queryForObject("select count(*) from ledger_expense_splits", Long.class)).isZero();
	}

	@Test
	void settlesTheProposedTransfer() throws Exception {
		write(post("/api/admin/ledger/expenses"), expense("Essence", 5000, aline, "AMOUNTS", split(malo, null, 5000)))
			.andExpect(status().isOk());

		write(post("/api/admin/ledger/settlements"), settlement(malo, aline, "5000", "2026-12-30"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.totalCents").value(5000))
			.andExpect(jsonPath("$.transfers", empty()))
			.andExpect(jsonPath("$.balances[*].balanceCents", contains(0, 0)))
			.andExpect(jsonPath("$.settlements[0].from.participantId").value(malo))
			.andExpect(jsonPath("$.settlements[0].to.name").value("Aline des Brumes"))
			.andExpect(jsonPath("$.settlements[0].amountCents").value(5000))
			.andExpect(jsonPath("$.settlements[0].settledOn").value("2026-12-30"));

		write(delete("/api/admin/ledger/settlements/" + onlyId("ledger_settlements")), null)
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.settlements", empty()))
			.andExpect(jsonPath("$.transfers[0].amountCents").value(5000));
	}

	/** La synthese est ouverte a tout connecte, sans libelle de depense ni email. */
	@Test
	void publishesOnlyNamesAndAmountsInTheSummary() throws Exception {
		write(post("/api/admin/ledger/expenses"), expense("Cadeau surprise", 1000, aline, "EQUAL", split(malo, null, null)))
			.andExpect(status().isOk());

		mvc.perform(get("/api/ledger/summary").with(user("invite@example.invalid").roles("USER")))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", "no-store"))
			.andExpect(content().json("""
				{
				  "viewerParticipantId": null,
				  "totalCents": 1000,
				  "balances": [
				    {"participantId": "%1$s", "name": "Aline des Brumes", "paidCents": 1000, "owedCents": 0, "balanceCents": 1000},
				    {"participantId": "%2$s", "name": "Malo Fer-de-Clef", "paidCents": 0, "owedCents": 1000, "balanceCents": -1000}
				  ],
				  "transfers": [{
				    "from": {"participantId": "%2$s", "name": "Malo Fer-de-Clef"},
				    "to": {"participantId": "%1$s", "name": "Aline des Brumes"},
				    "amountCents": 1000
				  }],
				  "pendingRepayments": []
				}
				""".formatted(aline, malo), JsonCompareMode.STRICT));
		mvc.perform(get("/api/ledger/summary")).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/admin/ledger").with(user("invite@example.invalid").roles("USER")))
			.andExpect(status().isForbidden());
	}

	@Test
	void keepsBalancesUntouchedUntilADeclaredRepaymentIsAccepted() throws Exception {
		maloOwesAline(5000);
		var debtor = adventurerUser("Malo Fer-de-Clef");

		mvc.perform(get("/api/ledger/summary").with(debtor))
			.andExpect(jsonPath("$.viewerParticipantId").value(malo));
		declare(debtor, aline, 5000)
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", "no-store"))
			.andExpect(jsonPath("$.transfers[0].amountCents").value(5000))
			.andExpect(jsonPath("$.pendingRepayments[0].from.participantId").value(malo))
			.andExpect(jsonPath("$.pendingRepayments[0].to.participantId").value(aline))
			.andExpect(jsonPath("$.pendingRepayments[0].amountCents").value(5000));
		declare(debtor, aline, 5000).andExpect(status().isConflict());
		// La meme somme ne doit pas pouvoir etre inscrite a la main en plus de la declaration.
		write(post("/api/admin/ledger/settlements"), settlement(malo, aline, "5000", "2026-12-30"))
			.andExpect(status().isConflict());

		var acceptance = "/api/admin/ledger/repayments/" + onlyId("ledger_repayments") + "/acceptance";
		write(post(acceptance), null)
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.pendingRepayments", empty()))
			.andExpect(jsonPath("$.transfers", empty()))
			.andExpect(jsonPath("$.settlements", hasSize(1)))
			.andExpect(jsonPath("$.settlements[0].amountCents").value(5000));
		write(post(acceptance), null).andExpect(status().isNotFound());
		assertThat(jdbc.queryForObject("select count(*) from ledger_settlements", Long.class)).isEqualTo(1);
	}

	@Test
	void leavesTheDebtWhenADeclaredRepaymentIsRejected() throws Exception {
		maloOwesAline(5000);
		var debtor = adventurerUser("Malo Fer-de-Clef");
		declare(debtor, aline, 5000).andExpect(status().isOk());

		write(delete("/api/admin/ledger/repayments/" + onlyId("ledger_repayments")), null)
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.pendingRepayments", empty()))
			.andExpect(jsonPath("$.settlements", empty()))
			.andExpect(jsonPath("$.transfers[0].amountCents").value(5000));
		declare(debtor, aline, 5000).andExpect(status().isOk());
	}

	@Test
	void letsOnlyTheDebtorDeclareWhatIsActuallyDue() throws Exception {
		maloOwesAline(5000);
		var debtor = adventurerUser("Malo Fer-de-Clef");

		declare(debtor, aline, 4999).andExpect(status().isConflict());
		declare(debtor, guide, 5000).andExpect(status().isConflict());
		declare(debtor, UNKNOWN, 5000).andExpect(status().isConflict());
		declare(adventurerUser("Aline des Brumes"), aline, 5000).andExpect(status().isConflict());
		declare(user("invite@example.invalid").roles("USER"), aline, 5000).andExpect(status().isForbidden());
		mvc.perform(post("/api/ledger/repayments").with(debtor).contentType(MediaType.APPLICATION_JSON)
			.content("{\"to\": \"%s\", \"amountCents\": 5000}".formatted(aline))).andExpect(status().isForbidden());
		assertThat(jdbc.queryForObject("select count(*) from ledger_repayments", Long.class)).isZero();
	}

	/** La depense disparue, la declaration doit rester traitable et retenir le participant. */
	@Test
	void keepsAParticipantWhileADeclarationNamesThem() throws Exception {
		write(post("/api/admin/ledger/expenses"), expense("Essence", 5000, guide, "AMOUNTS", split(malo, null, 5000)))
			.andExpect(status().isOk());
		declare(adventurerUser("Malo Fer-de-Clef"), guide, 5000).andExpect(status().isOk());
		write(delete("/api/admin/ledger/expenses/" + onlyId("ledger_expenses")), null)
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.participants[3].removable").value(false));

		write(delete("/api/admin/ledger/participants/" + guide), null).andExpect(status().isConflict());
		write(delete("/api/admin/ledger/repayments/" + onlyId("ledger_repayments")), null).andExpect(status().isOk());
		write(delete("/api/admin/ledger/participants/" + guide), null).andExpect(status().isOk());
	}

	private void maloOwesAline(long amount) throws Exception {
		write(post("/api/admin/ledger/expenses"), expense("Essence", amount, aline, "AMOUNTS", split(malo, null, amount)))
			.andExpect(status().isOk());
	}

	private ResultActions declare(RequestPostProcessor who, String to, long amount) throws Exception {
		return mvc.perform(post("/api/ledger/repayments").with(who).with(csrf()).contentType(MediaType.APPLICATION_JSON)
			.content("{\"to\": \"%s\", \"amountCents\": %d}".formatted(to, amount)));
	}

	private RequestPostProcessor adventurerUser(String name) {
		var id = UUID.randomUUID();
		var email = "ledger-test-" + id + "@example.invalid";
		jdbc.update("""
			insert into portal_identities(
				id, cloudflare_subject, normalized_email, access_mode, adventurer_id, selected_at, created_at, updated_at
			)
			select ?, ?, ?, 'ADVENTURER', id, now(), now(), now() from adventurers where name = ?
			""", id, "subject-" + id, email, name);
		return authentication(new UsernamePasswordAuthenticationToken(
			new CloudflareAccessPrincipal("subject-" + id, email), null, List.of(new SimpleGrantedAuthority("ROLE_USER"))));
	}

	@Test
	void staysOutOfTheOfflineSnapshot() throws Exception {
		var reader = user("invite@example.invalid").roles("USER");
		var before = mvc.perform(get("/api/public/content-version").with(reader))
			.andReturn().getResponse().getContentAsString();

		write(post("/api/admin/ledger/expenses"), expense("Dépense hors ligne", 1000, guide, "EQUAL", split(malo, null, null)))
			.andExpect(status().isOk());

		mvc.perform(get("/api/public/content-version").with(reader)).andExpect(content().json(before));
		mvc.perform(get("/api/public/offline-snapshot").with(reader))
			.andExpect(status().isOk())
			.andExpect(content().string(not(containsString("ledger"))))
			.andExpect(content().string(not(containsString("Le guide"))));
	}

	@ParameterizedTest
	@CsvSource(delimiter = '|', value = {
		"EQUAL    | 1    | null",
		"EQUAL    | null | 1000",
		"SHARES   | null | null",
		"SHARES   | 1    | 1000",
		"SHARES   | 0    | null",
		"SHARES   | 1001 | null",
		"SHARES   | 1.5  | null",
		"AMOUNTS  | null | null",
		"AMOUNTS  | 1    | 1000",
		"AMOUNTS  | null | 999",
		"AMOUNTS  | null | 1001",
		"AMOUNTS  | null | -1",
		"AMOUNTS  | null | 1000.4",
		"PERCENTS | null | null"
	})
	void refusesASplitThatDoesNotMatchItsMode(String mode, String shares, String amount) throws Exception {
		assertExpenseRefused(expense("Repas", 1000, aline, mode, split(malo, shares, amount)));
	}

	@ParameterizedTest
	@ValueSource(strings = { "0", "-1", "100000001", "12.5", "\"1000\"", "null", "9223372036854775808" })
	void refusesAnAmountOutOfBoundsOrNotInWholeCents(String amount) throws Exception {
		assertExpenseRefused(expense("Repas", amount, aline, "EQUAL", "\"2026-12-29\"", split(malo, null, null)));
		write(post("/api/admin/ledger/settlements"), settlement(malo, aline, amount, "2026-12-29"))
			.andExpect(status().isBadRequest());
		assertThat(jdbc.queryForObject("select count(*) from ledger_settlements", Long.class)).isZero();
	}

	@ParameterizedTest
	@ValueSource(strings = { "\"2026-02-30\"", "\"29/12/2026\"", "\"2026-12-29T10:00:00Z\"", "\"+999999999-01-01\"",
		"\"-0044-03-15\"", "20451", "null", "\"\"" })
	void refusesAnInvalidDate(String date) throws Exception {
		assertExpenseRefused(expense("Repas", "1000", aline, "EQUAL", date, split(malo, null, null)));
	}

	@Test
	void refusesIncoherentExpenses() throws Exception {
		assertExpenseRefused(expense("Repas", 1000, aline, "EQUAL"));
		assertExpenseRefused(expense("Repas", 1000, aline, "EQUAL", split(malo, null, null), split(malo, null, null)));
		assertExpenseRefused(expense("Repas", 1000, aline, "EQUAL", split(UNKNOWN, null, null)));
		assertExpenseRefused(expense("Repas", 1000, UNKNOWN, "EQUAL", split(malo, null, null)));
		assertExpenseRefused(expense("   ", 1000, aline, "EQUAL", split(malo, null, null)));
		assertExpenseRefused(expense("x".repeat(161), 1000, aline, "EQUAL", split(malo, null, null)));
	}

	@Test
	void acceptsTheHighestBounds() throws Exception {
		write(post("/api/admin/ledger/expenses"), expense("Donjon", 100_000_000, aline, "SHARES",
				split(aline, 1000, null), split(malo, 1000, null), split(guide, 1000, null)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.expenses[0].splits[*].owedCents", contains(33_333_334, 33_333_333, 33_333_333)));
	}

	@Test
	void refusesIncoherentSettlements() throws Exception {
		write(post("/api/admin/ledger/settlements"), settlement(malo, malo, "100", "2026-12-29"))
			.andExpect(status().isBadRequest());
		write(post("/api/admin/ledger/settlements"), settlement(malo, UNKNOWN, "100", "2026-12-29"))
			.andExpect(status().isBadRequest());
	}

	@Test
	void answersNotFoundForUnknownEntries() throws Exception {
		write(put("/api/admin/ledger/expenses/" + UNKNOWN),
			update("2026-12-29T10:00:00Z", expense("Repas", 1000, aline, "EQUAL", split(malo, null, null))))
			.andExpect(status().isNotFound());
		write(delete("/api/admin/ledger/expenses/" + UNKNOWN), null).andExpect(status().isNotFound());
		write(delete("/api/admin/ledger/settlements/" + UNKNOWN), null).andExpect(status().isNotFound());
		write(put("/api/admin/ledger/participants/" + UNKNOWN), "{\"name\": \"X\"}").andExpect(status().isNotFound());
		write(delete("/api/admin/ledger/participants/" + UNKNOWN), null).andExpect(status().isNotFound());
	}

	@Test
	void managesExternalParticipantsOnly() throws Exception {
		write(put("/api/admin/ledger/participants/" + guide), "{\"name\": \"La guide\"}")
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.participants[3].name").value("La guide"));
		write(put("/api/admin/ledger/participants/" + guide), "{\"name\": \" \"}").andExpect(status().isBadRequest());
		write(put("/api/admin/ledger/participants/" + aline), "{\"name\": \"X\"}").andExpect(status().isConflict());
		write(delete("/api/admin/ledger/participants/" + aline), null).andExpect(status().isConflict());

		write(post("/api/admin/ledger/settlements"), settlement(guide, aline, "100", "2026-12-29"))
			.andExpect(status().isOk());
		write(delete("/api/admin/ledger/participants/" + guide), null).andExpect(status().isConflict());

		write(delete("/api/admin/ledger/settlements/" + onlyId("ledger_settlements")), null).andExpect(status().isOk());
		write(delete("/api/admin/ledger/participants/" + guide), null)
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.participants", hasSize(3)));
	}

	@Test
	void followsTheLifeOfAnAdventurerSheet() throws Exception {
		var created = write(post("/api/admin/adventurers"), adventurer("Compta Temporaire")).andExpect(status().isOk())
			.andReturn().getResponse().getContentAsString();
		var adventurerId = json.readTree(created).get("id").asString();
		var participant = participantOf("Compta Temporaire");

		write(put("/api/admin/adventurers/" + adventurerId), adventurer("Compta Renommé")).andExpect(status().isOk());
		write(post("/api/admin/ledger/expenses"), expense("Repas", 1000, aline, "EQUAL", split(participant, null, null)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.participants[3].name").value("Compta Renommé"))
			.andExpect(jsonPath("$.expenses[0].splits[0].name").value("Compta Renommé"));

		write(delete("/api/admin/adventurers/" + adventurerId), null)
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.detail", containsString("comptes")));
		assertThat(participantOf("Compta Renommé")).isEqualTo(participant);

		write(delete("/api/admin/ledger/expenses/" + onlyId("ledger_expenses")), null).andExpect(status().isOk());
		write(delete("/api/admin/adventurers/" + adventurerId), null).andExpect(status().isOk());
		assertThat(jdbc.queryForObject("select count(*) from ledger_participants where id = ?::uuid", Long.class, participant))
			.isZero();
	}

	/** Une suppression concurrente attend la depense en cours, puis constate que le participant sert. */
	@Test
	void neverDeletesAParticipantReferencedByAConcurrentExpense() throws Exception {
		var deletion = new TransactionTemplate(transactions).execute((status) -> {
			context.getBean(LedgerParticipantService.class).requireInLedgerOrder(List.of(UUID.fromString(guide)));
			var concurrent = CompletableFuture.supplyAsync(() -> {
				try {
					return write(delete("/api/admin/ledger/participants/" + guide), null).andReturn().getResponse().getStatus();
				}
				catch (Exception exception) {
					throw new IllegalStateException(exception);
				}
			});
			awaitBlockedDeletion();
			jdbc.update("""
				insert into ledger_settlements(id, from_participant, to_participant, amount_cents, settled_on, created_by, created_at)
				values (gen_random_uuid(), ?::uuid, ?::uuid, 100, current_date, 'test', now())
				""", guide, aline);
			return concurrent;
		});

		assertThat(deletion.get(20, TimeUnit.SECONDS)).isEqualTo(409);
	}

	@Test
	void auditsEachWriteWithoutAmountNorName() throws Exception {
		write(post("/api/admin/ledger/expenses"), expense("Auberge", 4242, aline, "EQUAL", split(guide, null, null)))
			.andExpect(status().isOk());
		write(post("/api/admin/ledger/settlements"), settlement(guide, aline, "4242", "2026-12-29"))
			.andExpect(status().isOk());

		var latest = jdbc.queryForList("""
			select action, actor_email, summary from audit_logs order by created_at desc limit 3
			""");
		assertThat(latest).extracting((row) -> row.get("action"))
			.containsExactly("LEDGER_SETTLEMENT_CREATED", "LEDGER_EXPENSE_CREATED", "LEDGER_PARTICIPANT_CREATED");
		assertThat(latest).allSatisfy((row) -> {
			assertThat(row.get("actor_email")).isEqualTo("admin@example.invalid");
			assertThat(row.get("summary").toString()).doesNotContain("4242", "42,42", "Auberge", "guide", "Aline");
		});
	}

	private void awaitBlockedDeletion() {
		var deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(20);
		while (jdbc.queryForObject("select count(*) from pg_locks where not granted", Long.class) == 0) {
			assertThat(System.nanoTime()).as("la suppression doit attendre le verrou").isLessThan(deadline);
			Thread.onSpinWait();
		}
	}

	private void assertExpenseRefused(String body) throws Exception {
		write(post("/api/admin/ledger/expenses"), body).andExpect(status().isBadRequest());
		assertThat(jdbc.queryForObject("select count(*) from ledger_expenses", Long.class)).isZero();
	}

	private ResultActions write(MockHttpServletRequestBuilder request, String body) throws Exception {
		request.with(user("admin@example.invalid").roles("USER", "ADMIN")).with(csrf());
		return mvc.perform(body == null ? request : request.contentType(MediaType.APPLICATION_JSON).content(body));
	}

	private String expense(String label, long amount, String paidBy, String mode, String... splits) {
		return expense(label, String.valueOf(amount), paidBy, mode, "\"2026-12-29\"", splits);
	}

	private String expense(String label, String amount, String paidBy, String mode, String spentOn, String... splits) {
		return """
			{"label": "%s", "amountCents": %s, "paidBy": "%s", "spentOn": %s, "splitMode": "%s", "splits": [%s]}
			""".formatted(label, amount, paidBy, spentOn, mode, String.join(",", splits));
	}

	private String update(String expectedUpdatedAt, String expense) {
		return "{\"expectedUpdatedAt\": \"%s\", \"expense\": %s}".formatted(expectedUpdatedAt, expense);
	}

	/** Version telle que l'API la publie, donc telle qu'un client la renvoie. */
	private String expenseVersion() throws Exception {
		var body = mvc.perform(get("/api/admin/ledger").with(user("admin@example.invalid").roles("USER", "ADMIN")))
			.andReturn().getResponse().getContentAsString();
		return json.readTree(body).at("/expenses/0/updatedAt").asString();
	}

	private String split(String participantId, Object shares, Object amountCents) {
		return "{\"participantId\": \"%s\", \"shares\": %s, \"amountCents\": %s}"
			.formatted(participantId, shares, amountCents);
	}

	private String settlement(String from, String to, String amount, String settledOn) {
		return "{\"from\": \"%s\", \"to\": \"%s\", \"amountCents\": %s, \"settledOn\": \"%s\"}"
			.formatted(from, to, amount, settledOn);
	}

	private String adventurer(String name) {
		return """
			{"name": "%s", "title": "Test", "avatarPath": null, "avatarAlt": null, "shortDescription": "Test",
			 "strengths": "Test", "weaknesses": "Test", "visible": false, "displayOrder": 1}
			""".formatted(name);
	}

	private String participantOf(String adventurerName) {
		return jdbc.queryForObject("""
			select lp.id from ledger_participants lp join adventurers a on a.id = lp.adventurer_id where a.name = ?
			""", UUID.class, adventurerName).toString();
	}

	private String onlyId(String table) {
		return jdbc.queryForObject("select id from " + table, UUID.class).toString();
	}
}
