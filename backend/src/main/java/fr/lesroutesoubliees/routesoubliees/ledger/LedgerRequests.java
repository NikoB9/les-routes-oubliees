package fr.lesroutesoubliees.routesoubliees.ledger;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.OptBoolean;

import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.annotation.JsonDeserialize;
import tools.jackson.databind.deser.std.StdScalarDeserializer;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

final class LedgerLimits {

	static final long MAX_AMOUNT_CENTS = 100_000_000;
	static final long MAX_SHARES = 1_000;

	private LedgerLimits() {
	}
}

record LedgerExpenseRequest(
	@NotBlank @Size(max = 160) String label,
	@NotNull @Min(1) @Max(LedgerLimits.MAX_AMOUNT_CENTS)
	@JsonDeserialize(using = WholeNumberDeserializer.class) Long amountCents,
	@NotNull UUID paidBy,
	@NotNull @JsonFormat(pattern = "uuuu-MM-dd", lenient = OptBoolean.FALSE) LocalDate spentOn,
	@NotNull LedgerSplitMode splitMode,
	@NotEmpty List<@NotNull @Valid LedgerSplitRequest> splits
) {
}

/** {@code expectedUpdatedAt} : version lue par l'appelant, pour ne pas ecraser celle d'un autre. */
record LedgerExpenseUpdateRequest(
	@NotNull OffsetDateTime expectedUpdatedAt,
	@NotNull @Valid LedgerExpenseRequest expense
) {
}

record LedgerSplitRequest(
	@NotNull UUID participantId,
	@Min(1) @Max(LedgerLimits.MAX_SHARES)
	@JsonDeserialize(using = WholeNumberDeserializer.class) Long shares,
	@Min(0) @Max(LedgerLimits.MAX_AMOUNT_CENTS)
	@JsonDeserialize(using = WholeNumberDeserializer.class) Long amountCents
) {
}

record LedgerSettlementRequest(
	@NotNull UUID from,
	@NotNull UUID to,
	@NotNull @Min(1) @Max(LedgerLimits.MAX_AMOUNT_CENTS)
	@JsonDeserialize(using = WholeNumberDeserializer.class) Long amountCents,
	@NotNull @JsonFormat(pattern = "uuuu-MM-dd", lenient = OptBoolean.FALSE) LocalDate settledOn
) {
}

/** Le debiteur n'y figure pas : il est deduit de l'identite connectee. */
record LedgerRepaymentRequest(
	@NotNull UUID to,
	@NotNull @Min(1) @Max(LedgerLimits.MAX_AMOUNT_CENTS)
	@JsonDeserialize(using = WholeNumberDeserializer.class) Long amountCents
) {
}

record LedgerParticipantRequest(@NotBlank @Size(max = 160) String name) {
}

/** Refuse {@code 12.5} : par defaut, Jackson le tronquerait en 12 sans rien signaler. */
class WholeNumberDeserializer extends StdScalarDeserializer<Long> {

	WholeNumberDeserializer() {
		super(Long.class);
	}

	@Override
	public Long deserialize(JsonParser parser, DeserializationContext context) {
		if (!parser.hasToken(JsonToken.VALUE_NUMBER_INT)) {
			return (Long) context.handleUnexpectedToken(Long.class, parser);
		}
		return parser.getLongValue();
	}
}
