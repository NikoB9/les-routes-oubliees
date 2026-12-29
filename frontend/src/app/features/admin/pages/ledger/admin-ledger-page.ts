import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, switchMap, throwError } from 'rxjs';

import { LoadingIndicatorComponent } from '../../../../shared/components/loading-indicator/loading-indicator';
import { formatEuroCents } from '../../../../shared/utilities/euro';
import { EuroPipe } from '../../../../shared/utilities/euro.pipe';
import {
  LedgerRepayment,
  LedgerTransfer,
  pendingRepaymentFor,
} from '../../../ledger/ledger-api.models';
import { LedgerBalancesComponent } from '../../../ledger/ledger-balances/ledger-balances';
import {
  AdminLedger,
  AdminLedgerExpense,
  AdminLedgerSettlement,
  AdminLedgerSettlementCreate,
} from '../../admin-ledger-api.models';
import { AdminLedgerApiService } from '../../admin-ledger-api.service';
import { AdminConfirmationDialogComponent } from '../../shared/admin-confirmation-dialog/admin-confirmation-dialog';
import { formatIsoDay, todayIsoDay } from '../../shared/admin-format.utils';
import { problemDetail } from '../../shared/problem-detail';
import { ExpenseSubmission, LedgerExpenseFormComponent } from './ledger-expense-form';
import { LedgerFeedback, LedgerFeedbackComponent } from './ledger-feedback';
import { LedgerParticipantsComponent, ParticipantRemoval } from './ledger-participants';
import { LedgerSettlementFormComponent } from './ledger-settlement-form';

type LoadState = 'loading' | 'ready' | 'error';
type LedgerArea = 'page' | 'repayments' | 'transfers' | 'expenses' | 'settlements' | 'participants';

interface Write {
  area: LedgerArea;
  request: () => Observable<AdminLedger>;
  success: string;
  onSuccess?: () => void;
}

interface Confirmation {
  title: string;
  message: string;
  confirmLabel: string;
  write: Write;
}

/** Le transfert proposé a disparu des comptes entre l'affichage et la confirmation. */
class TransferOutdatedError extends Error {
  constructor(readonly ledger: AdminLedger) {
    super();
  }
}

const TRANSFER_OUTDATED =
  'Rien n’a été inscrit : les comptes ont changé entre-temps, peut-être parce que ce remboursement est déjà noté. Voici les comptes à jour.';
const LOAD_ERROR = 'Impossible de charger les comptes.';
const WRITE_REFUSED = 'Cette opération a été refusée.';
const OUTCOME_UNKNOWN_RELOADED =
  'Aucune confirmation reçue. Les comptes viennent d’être relus : vérifiez si l’opération y figure avant de recommencer.';
const OUTCOME_UNKNOWN_STALE =
  'Aucune confirmation reçue, et les comptes n’ont pas pu être relus. Relisez-les avant toute autre saisie.';

@Component({
  selector: 'app-admin-ledger-page',
  imports: [
    AdminConfirmationDialogComponent,
    EuroPipe,
    LedgerBalancesComponent,
    LedgerExpenseFormComponent,
    LedgerFeedbackComponent,
    LedgerParticipantsComponent,
    LedgerSettlementFormComponent,
    LoadingIndicatorComponent,
  ],
  templateUrl: './admin-ledger-page.html',
  styleUrls: ['../../shared/admin-page-base.css', './admin-ledger-page.css'],
})
export class AdminLedgerPage {
  private readonly api = inject(AdminLedgerApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = viewChild.required(AdminConfirmationDialogComponent);
  private readonly expenseForm = viewChild(LedgerExpenseFormComponent);
  private readonly settlementForm = viewChild(LedgerSettlementFormComponent);
  private readonly participantsSection = viewChild(LedgerParticipantsComponent);
  private readonly busy = signal(false);

  protected readonly loadState = signal<LoadState>('loading');
  protected readonly ledger = signal<AdminLedger | null>(null);
  protected readonly feedback = signal<(LedgerFeedback & { area: LedgerArea }) | null>(null);
  protected readonly confirmation = signal<Confirmation | null>(null);
  /** Une écriture a pu aboutir sans que les comptes affichés le montrent. */
  protected readonly stale = signal(false);
  protected readonly locked = computed(() => this.busy() || this.stale());
  protected readonly formatDay = formatIsoDay;
  protected readonly pendingRepaymentFor = pendingRepaymentFor;

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loadState.set('loading');
    this.feedback.set(null);
    this.api
      .getLedger()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (ledger) => {
          this.ledger.set(ledger);
          this.loadState.set('ready');
        },
        error: (error: unknown) => {
          this.loadState.set('error');
          this.reject('page', problemDetail(error, LOAD_ERROR));
        },
      });
  }

  protected feedbackFor(area: LedgerArea): LedgerFeedback | null {
    const feedback = this.feedback();
    return feedback?.area === area ? feedback : null;
  }

  protected reject(area: LedgerArea, message: string): void {
    this.feedback.set({ area, kind: 'error', message });
  }

  protected describeTransfer({ from, to, amountCents }: LedgerTransfer): string {
    return `${from.name} doit ${formatEuroCents(amountCents)} à ${to.name}`;
  }

  protected describeSplits(expense: AdminLedgerExpense): string {
    return expense.splits
      .map(({ name, shares, owedCents }) => {
        const detail = shares === null ? '' : ` (${shares} ${shares > 1 ? 'parts' : 'part'})`;
        return `${name}${detail} ${formatEuroCents(owedCents)}`;
      })
      .join(', ');
  }

  protected describeRepayment({ from, to, amountCents }: LedgerRepayment): string {
    return `${from.name} a versé ${formatEuroCents(amountCents)} à ${to.name}`;
  }

  /** Les dépenses ont pu changer depuis la déclaration : la valider créerait une dette inverse. */
  protected isStillDue(repayment: LedgerRepayment, transfers: readonly LedgerTransfer[]): boolean {
    return transfers.some(
      (transfer) =>
        transfer.amountCents === repayment.amountCents &&
        pendingRepaymentFor(transfer, [repayment]) !== null,
    );
  }

  protected askRepaymentAcceptance(repayment: LedgerRepayment, event: Event): void {
    this.ask(event.currentTarget, {
      title: 'Valider ce remboursement ?',
      message: `${this.describeRepayment(repayment)}. Le remboursement sera inscrit au ${formatIsoDay(repayment.declaredOn)} et les soldes recalculés.`,
      confirmLabel: 'Valider le remboursement',
      write: {
        area: 'repayments',
        request: () => this.api.acceptRepayment(repayment.id),
        success: `Remboursement de ${repayment.from.name} à ${repayment.to.name} validé.`,
      },
    });
  }

  protected askRepaymentRejection(repayment: LedgerRepayment, event: Event): void {
    this.ask(event.currentTarget, {
      title: 'Refuser cette déclaration ?',
      message: `La déclaration de ${repayment.from.name} sera retirée et la dette restera due. Personne n’est prévenu automatiquement.`,
      confirmLabel: 'Refuser la déclaration',
      write: {
        area: 'repayments',
        request: () => this.api.rejectRepayment(repayment.id),
        success: `Déclaration de ${repayment.from.name} refusée.`,
      },
    });
  }

  protected askTransferSettlement(transfer: LedgerTransfer, event: Event): void {
    const { from, to, amountCents } = transfer;
    const payload = {
      from: from.participantId,
      to: to.participantId,
      amountCents,
      settledOn: todayIsoDay(),
    };
    this.ask(event.currentTarget, {
      title: 'Marquer comme remboursé ?',
      message: `Un remboursement de ${formatEuroCents(amountCents)}, versé par ${from.name} à ${to.name}, sera inscrit à la date du jour.`,
      confirmLabel: 'Inscrire le remboursement',
      write: {
        area: 'transfers',
        request: () => this.settleIfStillDue(payload),
        success: `Remboursement de ${from.name} à ${to.name} inscrit.`,
      },
    });
  }

  /** Un autre administrateur a pu noter ce remboursement depuis l'affichage de la page. */
  private settleIfStillDue(payload: AdminLedgerSettlementCreate): Observable<AdminLedger> {
    return this.api.getLedger().pipe(
      switchMap((ledger) => {
        const stillDue = ledger.transfers.some(
          ({ from, to, amountCents }) =>
            from.participantId === payload.from &&
            to.participantId === payload.to &&
            amountCents === payload.amountCents,
        );
        return stillDue
          ? this.api.createSettlement(payload)
          : throwError(() => new TransferOutdatedError(ledger));
      }),
    );
  }

  protected saveExpense({ replaces, payload }: ExpenseSubmission): void {
    this.write({
      area: 'expenses',
      request: () =>
        replaces === null
          ? this.api.createExpense(payload)
          : this.api.updateExpense(replaces, payload),
      success: `Dépense « ${payload.label} » enregistrée.`,
      onSuccess: () => this.expenseForm()?.edit(null),
    });
  }

  protected editExpense(expense: AdminLedgerExpense): void {
    this.feedback.set(null);
    this.expenseForm()?.edit(expense);
  }

  protected askExpenseDeletion(expense: AdminLedgerExpense, event: Event): void {
    this.ask(event.currentTarget, {
      title: 'Supprimer cette dépense ?',
      message: `« ${expense.label} », ${formatEuroCents(expense.amountCents)}, sera définitivement supprimée et les soldes recalculés.`,
      confirmLabel: 'Supprimer définitivement',
      write: {
        area: 'expenses',
        request: () => this.api.deleteExpense(expense.id),
        success: `Dépense « ${expense.label} » supprimée.`,
        onSuccess: () => {
          if (this.expenseForm()?.editing()?.id === expense.id) {
            this.expenseForm()?.edit(null);
          }
        },
      },
    });
  }

  protected saveSettlement(payload: AdminLedgerSettlementCreate): void {
    this.write({
      area: 'settlements',
      request: () => this.api.createSettlement(payload),
      success: 'Remboursement inscrit.',
      onSuccess: () => this.settlementForm()?.clear(),
    });
  }

  protected askSettlementDeletion(settlement: AdminLedgerSettlement, event: Event): void {
    const { id, from, to, amountCents } = settlement;
    this.ask(event.currentTarget, {
      title: 'Supprimer ce remboursement ?',
      message: `Le remboursement de ${formatEuroCents(amountCents)}, versé par ${from.name} à ${to.name}, sera définitivement supprimé et la dette rétablie.`,
      confirmLabel: 'Supprimer définitivement',
      write: {
        area: 'settlements',
        request: () => this.api.deleteSettlement(id),
        success: `Remboursement de ${from.name} à ${to.name} supprimé.`,
      },
    });
  }

  protected addParticipant(name: string): void {
    this.write({
      area: 'participants',
      request: () => this.api.createParticipant(name),
      success: `${name} participe désormais aux comptes.`,
      onSuccess: () => this.participantsSection()?.clear(),
    });
  }

  protected renameParticipant({ id, name }: { id: string; name: string }): void {
    this.write({
      area: 'participants',
      request: () => this.api.renameParticipant(id, name),
      success: `Participant renommé en ${name}.`,
    });
  }

  protected askParticipantDeletion({ participant, trigger }: ParticipantRemoval): void {
    this.ask(trigger, {
      title: 'Supprimer ce participant ?',
      message: `${participant.name} ne pourra plus figurer dans une dépense ou un remboursement.`,
      confirmLabel: 'Supprimer définitivement',
      write: {
        area: 'participants',
        request: () => this.api.deleteParticipant(participant.id),
        success: `${participant.name} ne participe plus aux comptes.`,
      },
    });
  }

  protected confirm(): void {
    const confirmation = this.confirmation();
    this.confirmation.set(null);
    if (confirmation) {
      this.write(confirmation.write);
    }
  }

  protected reread(): void {
    if (!this.busy()) {
      this.busy.set(true);
      this.recover('page');
    }
  }

  private ask(trigger: EventTarget | null, confirmation: Confirmation): void {
    this.confirmation.set(confirmation);
    this.dialog().open(trigger);
  }

  /** Point de passage unique des écritures : une seule à la fois, quel que soit le bouton. */
  private write({ area, request, success, onSuccess }: Write): void {
    if (this.locked()) {
      return;
    }
    this.busy.set(true);
    this.feedback.set(null);
    // Volontairement sans `takeUntilDestroyed` : quitter la page n'annule pas une écriture.
    request().subscribe({
      next: (ledger) => {
        this.ledger.set(ledger);
        this.busy.set(false);
        onSuccess?.();
        this.feedback.set({ area, kind: 'success', message: success });
      },
      error: (error: unknown) => {
        if (error instanceof TransferOutdatedError) {
          this.ledger.set(error.ledger);
          this.busy.set(false);
          this.reject(area, TRANSFER_OUTDATED);
        } else if (error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500) {
          this.busy.set(false);
          this.reject(area, problemDetail(error, WRITE_REFUSED));
        } else {
          this.recover(area);
        }
      },
    });
  }

  /**
   * Sans réponse exploitable, l'écriture a peut-être abouti. Recommencer à l'aveugle inscrirait
   * deux fois un remboursement : les comptes sont relus avant de rendre la main.
   */
  private recover(area: LedgerArea): void {
    this.api
      .getLedger()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (ledger) => {
          this.ledger.set(ledger);
          this.stale.set(false);
          this.busy.set(false);
          this.reject(area, OUTCOME_UNKNOWN_RELOADED);
        },
        error: () => {
          this.stale.set(true);
          this.busy.set(false);
          this.reject('page', OUTCOME_UNKNOWN_STALE);
        },
      });
  }
}
