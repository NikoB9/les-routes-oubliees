import { Component, input } from '@angular/core';

import { formatEuroCents } from '../../../shared/utilities/euro';
import { EuroPipe } from '../../../shared/utilities/euro.pipe';
import { LedgerBalance } from '../ledger-api.models';

@Component({
  selector: 'app-ledger-balances',
  imports: [EuroPipe],
  templateUrl: './ledger-balances.html',
  styleUrl: './ledger-balances.css',
})
export class LedgerBalancesComponent {
  readonly balances = input.required<readonly LedgerBalance[]>();

  /** Le sens du solde est dit en mots : ni signe ni couleur ne le portent seuls. */
  protected describe({ balanceCents }: LedgerBalance): string {
    if (balanceCents === 0) {
      return 'à jour';
    }
    return balanceCents > 0
      ? `à recevoir ${formatEuroCents(balanceCents)}`
      : `doit ${formatEuroCents(-balanceCents)}`;
  }
}
