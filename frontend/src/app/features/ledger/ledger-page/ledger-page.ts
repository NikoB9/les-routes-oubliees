import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { isOfflineError } from '../../../core/offline/offline-error';
import { LoadingIndicatorComponent } from '../../../shared/components/loading-indicator/loading-indicator';
import { EuroPipe } from '../../../shared/utilities/euro.pipe';
import { LedgerSummary } from '../ledger-api.models';
import { LedgerApiService } from '../ledger-api.service';
import { LedgerBalancesComponent } from '../ledger-balances/ledger-balances';

type LedgerView =
  | { state: 'loading' }
  | { state: 'offline' }
  | { state: 'error' }
  | { state: 'ready'; summary: LedgerSummary };

@Component({
  selector: 'app-ledger-page',
  imports: [EuroPipe, LedgerBalancesComponent, LoadingIndicatorComponent],
  templateUrl: './ledger-page.html',
  styleUrl: './ledger-page.css',
})
export class LedgerPage {
  private readonly api = inject(LedgerApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly view = signal<LedgerView>({ state: 'loading' });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.view.set({ state: 'loading' });
    this.api
      .getSummary()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (summary) => this.view.set({ state: 'ready', summary }),
        error: (error: unknown) =>
          this.view.set({ state: isOfflineError(error) ? 'offline' : 'error' }),
      });
  }
}
