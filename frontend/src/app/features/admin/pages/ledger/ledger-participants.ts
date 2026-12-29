import { Component, computed, input, output, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

import { AdminLedgerParticipant } from '../../admin-ledger-api.models';

const MAX_NAME_LENGTH = 160;

export interface ParticipantRemoval {
  participant: AdminLedgerParticipant;
  trigger: EventTarget | null;
}

@Component({
  selector: 'app-ledger-participants',
  imports: [ReactiveFormsModule],
  templateUrl: './ledger-participants.html',
  styleUrls: ['../../shared/admin-page-base.css', './ledger-forms.css', './ledger-participants.css'],
})
export class LedgerParticipantsComponent {
  readonly participants = input.required<readonly AdminLedgerParticipant[]>();
  readonly locked = input.required<boolean>();
  readonly added = output<string>();
  readonly renamed = output<{ id: string; name: string }>();
  readonly removal = output<ParticipantRemoval>();
  readonly rejected = output<string>();

  protected readonly maxNameLength = MAX_NAME_LENGTH;
  protected readonly adventurers = computed(() =>
    this.participants()
      .filter((participant) => participant.adventurerId !== null)
      .map((participant) => participant.name),
  );
  protected readonly externals = computed(() =>
    this.participants()
      .filter((participant) => participant.adventurerId === null)
      .map((participant) => ({
        participant,
        name: new FormControl(participant.name, { nonNullable: true }),
      })),
  );
  protected readonly newName = new FormControl('', { nonNullable: true });
  protected readonly newNameRejected = signal(false);

  clear(): void {
    this.newName.reset();
  }

  protected add(event: Event): void {
    event.preventDefault();
    if (this.locked()) {
      return;
    }
    const name = this.readName(this.newName);
    this.newNameRejected.set(name === null);
    if (name !== null) {
      this.added.emit(name);
    }
  }

  protected rename(id: string, control: FormControl<string>): void {
    if (this.locked()) {
      return;
    }
    const name = this.readName(control);
    if (name !== null) {
      this.renamed.emit({ id, name });
    }
  }

  private readName(control: FormControl<string>): string | null {
    const name = control.value.trim();
    if (!name || name.length > MAX_NAME_LENGTH) {
      this.rejected.emit(`Saisissez un nom de ${MAX_NAME_LENGTH} caractères maximum.`);
      return null;
    }
    return name;
  }
}
