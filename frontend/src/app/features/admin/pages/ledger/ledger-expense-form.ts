import { Component, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  FormRecord,
  NonNullableFormBuilder,
  ReactiveFormsModule,
} from '@angular/forms';

import { formatEuroCents, toEuroInput } from '../../../../shared/utilities/euro';
import { EuroPipe } from '../../../../shared/utilities/euro.pipe';
import {
  AdminLedgerExpense,
  AdminLedgerExpenseUpsert,
  AdminLedgerParticipant,
  LedgerSplitMode,
} from '../../admin-ledger-api.models';
import { todayIsoDay } from '../../shared/admin-format.utils';
import {
  ExpenseDraft,
  ExpenseErrors,
  previewSplit,
  readExpense,
  remainingCents,
} from './ledger-drafts';
import { LedgerParticipantLabelPipe } from './ledger-participant-label.pipe';

type SplitRow = FormGroup<{
  selected: FormControl<boolean>;
  shares: FormControl<number | null>;
  amount: FormControl<string>;
}>;

export interface ExpenseSubmission {
  /** `null` pour une nouvelle dépense. */
  replaces: AdminLedgerExpense | null;
  payload: AdminLedgerExpenseUpsert;
}

const NO_ERRORS: ExpenseErrors = { rows: {} };

@Component({
  selector: 'app-ledger-expense-form',
  imports: [EuroPipe, LedgerParticipantLabelPipe, ReactiveFormsModule],
  templateUrl: './ledger-expense-form.html',
  styleUrls: ['../../shared/admin-page-base.css', './ledger-forms.css', './ledger-expense-form.css'],
})
export class LedgerExpenseFormComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly labelInput = viewChild.required<ElementRef<HTMLInputElement>>('labelInput');

  readonly participants = input.required<readonly AdminLedgerParticipant[]>();
  readonly locked = input.required<boolean>();
  readonly submitted = output<ExpenseSubmission>();
  readonly rejected = output<string>();

  readonly editing = signal<AdminLedgerExpense | null>(null);

  protected readonly splitModes: readonly { value: LedgerSplitMode; label: string }[] = [
    { value: 'EQUAL', label: 'À parts égales' },
    { value: 'SHARES', label: 'En parts : un couple compte pour 2, par exemple' },
    { value: 'AMOUNTS', label: 'Montants exacts' },
  ];
  protected readonly form = this.fb.group({
    label: '',
    amount: '',
    paidBy: '',
    spentOn: todayIsoDay(),
    splitMode: 'EQUAL' as LedgerSplitMode,
    rows: new FormRecord<SplitRow>({}),
  });

  private readonly formChanges = toSignal(this.form.valueChanges);
  private readonly wasSubmitted = signal(false);
  private readonly draft = computed<ExpenseDraft>(() => {
    this.formChanges();
    this.editing();
    const { label, amount, paidBy, spentOn, splitMode } = this.form.getRawValue();
    const rows = this.participants().map((participant) => ({
      participantId: participant.id,
      ...this.row(participant).getRawValue(),
    }));
    return { label, amount, paidBy, spentOn, splitMode, rows };
  });

  protected readonly someHidden = computed(() => this.participants().some(({ hidden }) => hidden));
  protected readonly preview = computed(() => previewSplit(this.draft()));
  protected readonly errors = computed(() => {
    const reading = readExpense(this.draft());
    return !this.wasSubmitted() || reading.ok ? NO_ERRORS : reading.errors;
  });
  protected readonly remaining = computed(() => {
    const cents = remainingCents(this.draft());
    if (cents === null) {
      return 'Saisissez le montant de la dépense pour suivre le reste à répartir.';
    }
    if (cents === 0) {
      return 'Tout est réparti.';
    }
    return cents > 0
      ? `Reste à répartir : ${formatEuroCents(cents)}`
      : `Dépassement : ${formatEuroCents(-cents)} de trop`;
  });

  /** Ouvre une dépense existante, ou vide le formulaire. */
  edit(expense: AdminLedgerExpense | null): void {
    this.wasSubmitted.set(false);
    this.editing.set(expense);
    this.form.setControl('rows', new FormRecord<SplitRow>({}));
    if (!expense) {
      this.form.reset();
      return;
    }
    this.form.reset({
      label: expense.label,
      amount: toEuroInput(expense.amountCents),
      paidBy: expense.paidBy.participantId,
      spentOn: expense.spentOn,
      splitMode: expense.splitMode,
    });
    for (const split of expense.splits) {
      const amount = expense.splitMode === 'AMOUNTS' ? toEuroInput(split.owedCents) : '';
      this.form.controls.rows.addControl(
        split.participantId,
        this.buildRow(true, split.shares ?? 1, amount),
      );
    }
    this.labelInput().nativeElement.focus();
  }

  protected submit(): void {
    if (this.locked()) {
      return;
    }
    this.wasSubmitted.set(true);
    const reading = readExpense(this.draft());
    if (reading.ok) {
      this.submitted.emit({ replaces: this.editing(), payload: reading.payload });
    } else {
      this.rejected.emit('La dépense contient des erreurs. Corrigez les champs signalés.');
    }
  }

  /**
   * Un participant peut arriver pendant la saisie : sa ligne naît à la demande. Sur un
   * formulaire vierge, tout le monde est coché sauf les fiches masquées, dont le nom ne doit pas
   * devenir public par défaut. Personne ne s'ajoute à une répartition déjà commencée.
   */
  protected row({ id, hidden }: AdminLedgerParticipant): SplitRow {
    const rows = this.form.controls.rows;
    if (!rows.controls[id]) {
      const selected = !hidden && this.editing() === null && !this.form.dirty;
      rows.addControl(id, this.buildRow(selected, 1, ''), { emitEvent: false });
    }
    return rows.controls[id];
  }

  private buildRow(selected: boolean, shares: number, amount: string): SplitRow {
    return this.fb.group({
      selected: this.fb.control(selected),
      shares: this.fb.control<number | null>(shares),
      amount: this.fb.control(amount),
    });
  }
}
