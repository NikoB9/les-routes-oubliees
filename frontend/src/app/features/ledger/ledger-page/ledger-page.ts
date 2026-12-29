import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { isOfflineError } from '../../../core/offline/offline-error';
import { LoadingIndicatorComponent } from '../../../shared/components/loading-indicator/loading-indicator';
import { EuroPipe } from '../../../shared/utilities/euro.pipe';
import { LedgerSummary, LedgerTransfer, pendingRepaymentFor } from '../ledger-api.models';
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

  private readonly feedbackMessage = viewChild<ElementRef<HTMLElement>>('feedbackMessage');

  protected readonly view = signal<LedgerView>({ state: 'loading' });
  protected readonly declaring = signal(false);
  protected readonly feedback = signal<{ kind: 'success' | 'error'; message: string } | null>(null);
  protected readonly pendingRepaymentFor = pendingRepaymentFor;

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

  /** Recommencer est sans danger : le backend refuse une seconde déclaration identique. */
  protected declareRepayment(transfer: LedgerTransfer): void {
    if (this.declaring()) {
      return;
    }
    this.declaring.set(true);
    this.feedback.set(null);
    this.api
      .declareRepayment(transfer)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (summary) => {
          this.view.set({ state: 'ready', summary });
          this.announce(
            'success',
            `Votre remboursement à ${transfer.to.name} est signalé. Les soldes changeront quand un administrateur l’aura validé.`,
          );
        },
        error: (error: unknown) => {
          if (error instanceof HttpErrorResponse && error.status === 409) {
            this.refreshAfterConflict();
          } else {
            this.announce('error', 'Votre remboursement n’a pas pu être signalé. Réessayez.');
          }
        },
      });
  }

  private refreshAfterConflict(): void {
    const message = 'Les comptes ont changé entre-temps ou ce remboursement est déjà signalé.';
    this.api
      .getSummary()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (summary) => {
          this.view.set({ state: 'ready', summary });
          this.announce('error', `${message} Voici les comptes à jour.`);
        },
        error: () => this.announce('error', `${message} Rechargez la page.`),
      });
  }

  /** Le bouton pressé vient souvent de disparaître : le focus suit le message. */
  private announce(kind: 'success' | 'error', message: string): void {
    this.declaring.set(false);
    this.feedback.set({ kind, message });
    this.feedbackMessage()?.nativeElement.focus();
  }
}
