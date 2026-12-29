import { Component, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';

import { AdminLedgerParticipant, AdminLedgerSettlementCreate } from '../../admin-ledger-api.models';
import { todayIsoDay } from '../../shared/admin-format.utils';
import { SettlementErrors, readSettlement } from './ledger-drafts';
import { LedgerParticipantLabelPipe } from './ledger-participant-label.pipe';

const NO_ERRORS: SettlementErrors = {};

@Component({
  selector: 'app-ledger-settlement-form',
  imports: [LedgerParticipantLabelPipe, ReactiveFormsModule],
  templateUrl: './ledger-settlement-form.html',
  styleUrls: ['../../shared/admin-page-base.css', './ledger-forms.css'],
})
export class LedgerSettlementFormComponent {
  readonly participants = input.required<readonly AdminLedgerParticipant[]>();
  readonly locked = input.required<boolean>();
  readonly submitted = output<AdminLedgerSettlementCreate>();
  readonly rejected = output<string>();

  protected readonly form = inject(NonNullableFormBuilder).group({
    from: '',
    to: '',
    amount: '',
    settledOn: todayIsoDay(),
  });

  private readonly formChanges = toSignal(this.form.valueChanges);
  private readonly wasSubmitted = signal(false);

  protected readonly errors = computed(() => {
    this.formChanges();
    const reading = readSettlement(this.form.getRawValue());
    return !this.wasSubmitted() || reading.ok ? NO_ERRORS : reading.errors;
  });

  clear(): void {
    this.wasSubmitted.set(false);
    this.form.reset();
  }

  protected submit(): void {
    if (this.locked()) {
      return;
    }
    this.wasSubmitted.set(true);
    const reading = readSettlement(this.form.getRawValue());
    if (reading.ok) {
      this.submitted.emit(reading.payload);
    } else {
      this.rejected.emit('Le remboursement contient des erreurs. Corrigez les champs signalés.');
    }
  }
}
