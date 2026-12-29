import { parseEuroCents } from '../../../../shared/utilities/euro';
import {
  AdminLedgerExpenseUpsert,
  AdminLedgerSettlementCreate,
  LedgerSplitMode,
} from '../../admin-ledger-api.models';

const MAX_AMOUNT_CENTS = 100_000_000;
const MAX_SHARES = 1_000;
const MAX_LABEL_LENGTH = 160;

const AMOUNT_ERROR = 'Saisissez un montant entre 0,01 et 1 000 000 €, par exemple 12,50.';

/** Saisie d'une dépense, telle que tapée. */
export interface ExpenseDraft {
  label: string;
  amount: string;
  paidBy: string;
  spentOn: string;
  splitMode: LedgerSplitMode;
  rows: readonly ExpenseDraftRow[];
}

export interface ExpenseDraftRow {
  participantId: string;
  selected: boolean;
  shares: number | null;
  amount: string;
}

export interface SettlementDraft {
  from: string;
  to: string;
  amount: string;
  settledOn: string;
}

export type Reading<Payload, Errors> =
  | { ok: true; payload: Payload }
  | { ok: false; errors: Errors };

export interface ExpenseErrors {
  label?: string;
  amount?: string;
  paidBy?: string;
  spentOn?: string;
  /** Répartition dans son ensemble : aucun bénéficiaire, ou total des montants inexact. */
  split?: string;
  /** Part ou montant illisible, par participant. */
  rows: Readonly<Record<string, string>>;
}

export type SettlementErrors = Partial<Record<keyof SettlementDraft, string>>;

export function readExpense(draft: ExpenseDraft): Reading<AdminLedgerExpenseUpsert, ExpenseErrors> {
  const errors: Omit<ExpenseErrors, 'rows'> = {};
  const rowErrors: Record<string, string> = {};
  const label = draft.label.trim();
  const amountCents = readAmount(draft.amount);

  if (!label || label.length > MAX_LABEL_LENGTH) {
    errors.label = `Saisissez un libellé de ${MAX_LABEL_LENGTH} caractères maximum.`;
  }
  if (amountCents === null) {
    errors.amount = AMOUNT_ERROR;
  }
  if (!draft.paidBy) {
    errors.paidBy = 'Choisissez la personne qui a payé.';
  }
  if (!draft.spentOn) {
    errors.spentOn = 'Choisissez la date de la dépense.';
  }

  const splits = selectedRows(draft).map((row) => {
    const shares = draft.splitMode === 'SHARES' ? readShares(row.shares) : null;
    const owed = draft.splitMode === 'AMOUNTS' ? parseEuroCents(row.amount) : null;
    if (draft.splitMode === 'SHARES' && shares === null) {
      rowErrors[row.participantId] = `Saisissez un nombre entier de parts, de 1 à ${MAX_SHARES}.`;
    }
    if (draft.splitMode === 'AMOUNTS' && owed === null) {
      rowErrors[row.participantId] = 'Saisissez un montant, par exemple 12,50.';
    }
    return { participantId: row.participantId, shares, amountCents: owed };
  });
  const rowsAreValid = Object.keys(rowErrors).length === 0;

  if (splits.length === 0) {
    errors.split = 'Cochez au moins une personne concernée.';
  } else if (rowsAreValid && remainingCents(draft)) {
    errors.split = 'Le total des montants doit être égal au montant de la dépense.';
  }

  if (amountCents === null || !rowsAreValid || Object.keys(errors).length > 0) {
    return { ok: false, errors: { ...errors, rows: rowErrors } };
  }
  const { paidBy, spentOn, splitMode } = draft;
  return { ok: true, payload: { label, amountCents, paidBy, spentOn, splitMode, splits } };
}

export function readSettlement(
  draft: SettlementDraft,
): Reading<AdminLedgerSettlementCreate, SettlementErrors> {
  const errors: SettlementErrors = {};
  const amountCents = readAmount(draft.amount);

  if (!draft.from) {
    errors.from = 'Choisissez la personne qui rembourse.';
  }
  if (!draft.to) {
    errors.to = 'Choisissez la personne remboursée.';
  } else if (draft.to === draft.from) {
    errors.to = 'Choisissez deux personnes différentes.';
  }
  if (amountCents === null) {
    errors.amount = AMOUNT_ERROR;
  }
  if (!draft.settledOn) {
    errors.settledOn = 'Choisissez la date du remboursement.';
  }

  if (amountCents === null || Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }
  const { from, to, settledOn } = draft;
  return { ok: true, payload: { from, to, amountCents, settledOn } };
}

/**
 * En montants exacts, ce qu'il reste à répartir, négatif en cas de dépassement. Un montant
 * encore illisible compte pour zéro. `null` hors de ce mode ou sans montant total.
 */
export function remainingCents(draft: ExpenseDraft): number | null {
  const total = readAmount(draft.amount);
  if (draft.splitMode !== 'AMOUNTS' || total === null) {
    return null;
  }
  return selectedRows(draft).reduce((rest, row) => rest - (parseEuroCents(row.amount) ?? 0), total);
}

/** Aperçu indicatif des modes calculés, par participant. Le serveur fait foi. */
export function previewSplit(draft: ExpenseDraft): ReadonlyMap<string, number> {
  const total = readAmount(draft.amount);
  const rows = selectedRows(draft);
  const weights = rows.map((row) => (draft.splitMode === 'EQUAL' ? 1 : readShares(row.shares)));
  if (total === null || draft.splitMode === 'AMOUNTS' || !weights.every((weight) => weight !== null)) {
    return new Map();
  }
  const owed = allocate(total, weights);
  return new Map(rows.map((row, index) => [row.participantId, owed[index]]));
}

/** Plus fort reste, départagé par l'ordre des participants : la somme vaut toujours le total. */
export function allocate(totalCents: number, weights: readonly number[]): number[] {
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  const quotas = weights.map((weight, index) => {
    const remainder = (totalCents * weight) % weightSum;
    return { index, remainder, cents: (totalCents * weight - remainder) / weightSum };
  });
  const missing = quotas.reduce((rest, quota) => rest - quota.cents, totalCents);
  const favoured = new Set(
    [...quotas]
      .sort((left, right) => right.remainder - left.remainder || left.index - right.index)
      .slice(0, missing)
      .map((quota) => quota.index),
  );
  return quotas.map((quota) => quota.cents + (favoured.has(quota.index) ? 1 : 0));
}

function selectedRows(draft: ExpenseDraft): ExpenseDraftRow[] {
  return draft.rows.filter((row) => row.selected);
}

function readAmount(input: string): number | null {
  const cents = parseEuroCents(input);
  return cents !== null && cents >= 1 && cents <= MAX_AMOUNT_CENTS ? cents : null;
}

function readShares(shares: number | null): number | null {
  return shares !== null && Number.isInteger(shares) && shares >= 1 && shares <= MAX_SHARES
    ? shares
    : null;
}
