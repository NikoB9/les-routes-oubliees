import { Pipe, PipeTransform } from '@angular/core';

import { AdminLedgerParticipant } from '../../admin-ledger-api.models';

/** Nom à proposer dans une saisie, avec l'avertissement d'une fiche masquée. */
@Pipe({ name: 'participantLabel' })
export class LedgerParticipantLabelPipe implements PipeTransform {
  transform({ name, hidden }: AdminLedgerParticipant): string {
    return hidden ? `${name} (fiche masquée)` : name;
  }
}
