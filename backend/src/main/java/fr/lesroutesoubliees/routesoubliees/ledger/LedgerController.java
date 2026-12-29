package fr.lesroutesoubliees.routesoubliees.ledger;

import java.util.UUID;

import jakarta.validation.Valid;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import fr.lesroutesoubliees.routesoubliees.auth.AdminIdentity;
import fr.lesroutesoubliees.routesoubliees.auth.AdminSection;
import fr.lesroutesoubliees.routesoubliees.auth.RequiresAdminSection;

@RestController
@RequestMapping("/api/ledger")
class LedgerController {

	private final LedgerService ledger;

	LedgerController(LedgerService ledger) {
		this.ledger = ledger;
	}

	@GetMapping("/summary")
	ResponseEntity<LedgerSummaryResponse> summary() {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ledger.summary());
	}
}

/** Chaque ecriture renvoie le carnet complet, relu apres validation de la transaction. */
@RestController
@RequestMapping("/api/admin/ledger")
@RequiresAdminSection(AdminSection.LEDGER)
class AdminLedgerController {

	private final LedgerService ledger;
	private final LedgerParticipantService participants;
	private final AdminIdentity identity;

	AdminLedgerController(LedgerService ledger, LedgerParticipantService participants, AdminIdentity identity) {
		this.ledger = ledger;
		this.participants = participants;
		this.identity = identity;
	}

	@GetMapping
	ResponseEntity<AdminLedgerResponse> ledger() {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ledger.ledger());
	}

	@PostMapping("/expenses")
	ResponseEntity<AdminLedgerResponse> createExpense(
		@Valid @RequestBody LedgerExpenseRequest request,
		Authentication authentication
	) {
		ledger.createExpense(request, identity.email(authentication));
		return ledger();
	}

	@PutMapping("/expenses/{id}")
	ResponseEntity<AdminLedgerResponse> updateExpense(
		@PathVariable UUID id,
		@Valid @RequestBody LedgerExpenseUpdateRequest request,
		Authentication authentication
	) {
		ledger.updateExpense(id, request, identity.email(authentication));
		return ledger();
	}

	@DeleteMapping("/expenses/{id}")
	ResponseEntity<AdminLedgerResponse> deleteExpense(@PathVariable UUID id, Authentication authentication) {
		ledger.deleteExpense(id, identity.email(authentication));
		return ledger();
	}

	@PostMapping("/settlements")
	ResponseEntity<AdminLedgerResponse> createSettlement(
		@Valid @RequestBody LedgerSettlementRequest request,
		Authentication authentication
	) {
		ledger.createSettlement(request, identity.email(authentication));
		return ledger();
	}

	@DeleteMapping("/settlements/{id}")
	ResponseEntity<AdminLedgerResponse> deleteSettlement(@PathVariable UUID id, Authentication authentication) {
		ledger.deleteSettlement(id, identity.email(authentication));
		return ledger();
	}

	@PostMapping("/participants")
	ResponseEntity<AdminLedgerResponse> createParticipant(
		@Valid @RequestBody LedgerParticipantRequest request,
		Authentication authentication
	) {
		participants.createExternal(request, identity.email(authentication));
		return ledger();
	}

	@PutMapping("/participants/{id}")
	ResponseEntity<AdminLedgerResponse> renameParticipant(
		@PathVariable UUID id,
		@Valid @RequestBody LedgerParticipantRequest request,
		Authentication authentication
	) {
		participants.renameExternal(id, request, identity.email(authentication));
		return ledger();
	}

	@DeleteMapping("/participants/{id}")
	ResponseEntity<AdminLedgerResponse> deleteParticipant(@PathVariable UUID id, Authentication authentication) {
		participants.deleteExternal(id, identity.email(authentication));
		return ledger();
	}
}
