import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

import { LoadingIndicatorComponent } from '../../../../shared/components/loading-indicator/loading-indicator';
import { AdminAllowedEmail, AdminAllowedEmailUpdate } from '../../admin-api.models';
import { AdminApiService } from '../../admin-api.service';
import { grantableAdminTabs } from '../../admin-tabs';
import {
  AdminAccessFieldsComponent,
  AdminAccessForm,
  createAdminAccessForm,
  readAdminAccess,
} from '../../shared/admin-access-fields/admin-access-fields';
import { AdminConfirmationDialogComponent } from '../../shared/admin-confirmation-dialog/admin-confirmation-dialog';
import { problemDetail } from '../../shared/problem-detail';

type LoadState = 'loading' | 'ready' | 'error';
type AdministratorForm = FormGroup<{ label: FormControl<string>; access: AdminAccessForm }>;

const ADMINISTRATOR_ERROR_GENERIC =
  "Impossible de traiter les administrateurs autorisés. Vérifiez l'email et gardez au moins un administrateur général actif.";
const ADMINISTRATOR_ERROR_INVALID_FORM =
  "Le formulaire contient des erreurs. Corrigez l'email, le libellé ou les onglets signalés.";

@Component({
  selector: 'app-admin-administrators-page',
  imports: [
    AdminAccessFieldsComponent,
    AdminConfirmationDialogComponent,
    LoadingIndicatorComponent,
    ReactiveFormsModule,
  ],
  templateUrl: './administrators-page.html',
  styleUrls: ['../../shared/admin-page-base.css', './administrators-page.css'],
})
export class AdminAdministratorsPage {
  private readonly adminApi = inject(AdminApiService);
  private readonly errorSummary = viewChild<ElementRef<HTMLElement>>('errorSummary');
  private readonly deleteDialog = viewChild.required<AdminConfirmationDialogComponent>('deleteDialog');
  private readonly administratorForms = new Map<string, AdministratorForm>();

  protected readonly loadState = signal<LoadState>('loading');
  protected readonly allowedEmails = signal<AdminAllowedEmail[]>([]);
  protected readonly errorMessage = signal('');
  protected readonly saved = signal(false);
  protected readonly pendingDeletion = signal<AdminAllowedEmail | null>(null);
  protected readonly createForm = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email, Validators.maxLength(320)],
    }),
    label: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(120)],
    }),
    access: createAdminAccessForm(),
  });

  constructor() {
    this.loadAllowedEmails();
  }

  protected clearFeedback() {
    this.saved.set(false);
    this.errorMessage.set('');
  }

  protected createAllowedEmail() {
    this.createForm.markAllAsTouched();
    if (this.createForm.invalid) {
      this.showError(ADMINISTRATOR_ERROR_INVALID_FORM);
      return;
    }

    const value = this.createForm.getRawValue();
    this.adminApi
      .createAllowedEmail({
        email: value.email.trim(),
        label: value.label.trim() || null,
        ...readAdminAccess(this.createForm.controls.access),
      })
      .subscribe({
        next: (created) => {
          this.allowedEmails.update((items) => [created, ...items]);
          this.administratorForms.set(created.id, this.buildForm(created));
          this.createForm.reset();
          this.saved.set(true);
          this.errorMessage.set('');
        },
        error: (error: unknown) => this.showError(problemDetail(error, ADMINISTRATOR_ERROR_GENERIC)),
      });
  }

  protected administratorForm(id: string): AdministratorForm {
    const form = this.administratorForms.get(id);
    if (!form) {
      throw new Error(`Formulaire introuvable pour ${id}`);
    }
    return form;
  }

  protected accessSummary(allowedEmail: AdminAllowedEmail): string {
    if (allowedEmail.general) {
      return 'administrateur général';
    }
    const labels = grantableAdminTabs
      .filter((tab) => allowedEmail.sections.includes(tab.section))
      .map((tab) => tab.label);
    return `accès limité : ${labels.join(', ')}`;
  }

  protected saveAdministrator(allowedEmail: AdminAllowedEmail) {
    const form = this.administratorForm(allowedEmail.id);
    form.markAllAsTouched();
    if (form.invalid) {
      this.showError(ADMINISTRATOR_ERROR_INVALID_FORM);
      return;
    }
    this.updateAllowedEmail(allowedEmail, {
      label: form.controls.label.value.trim() || null,
      active: allowedEmail.active,
      ...readAdminAccess(form.controls.access),
    });
  }

  protected toggleAllowedEmail(allowedEmail: AdminAllowedEmail) {
    this.updateAllowedEmail(allowedEmail, {
      label: allowedEmail.label,
      active: !allowedEmail.active,
      general: allowedEmail.general,
      sections: allowedEmail.sections,
    });
  }

  protected askDeletion(allowedEmail: AdminAllowedEmail, event: Event) {
    this.pendingDeletion.set(allowedEmail);
    this.deleteDialog().open(event.currentTarget);
  }

  protected cancelDeletion() {
    this.pendingDeletion.set(null);
  }

  protected confirmDeletion() {
    const allowedEmail = this.pendingDeletion();
    if (!allowedEmail) return;
    this.pendingDeletion.set(null);
    this.adminApi.deleteAllowedEmail(allowedEmail.id).subscribe({
      next: () => {
        this.allowedEmails.update((items) => items.filter((item) => item.id !== allowedEmail.id));
        this.administratorForms.delete(allowedEmail.id);
        this.saved.set(true);
        this.errorMessage.set('');
      },
      error: (error: unknown) => this.showError(problemDetail(error, ADMINISTRATOR_ERROR_GENERIC)),
    });
  }

  private loadAllowedEmails() {
    this.adminApi.listAllowedEmails().subscribe({
      next: (allowedEmails) => {
        this.allowedEmails.set(allowedEmails);
        this.rebuildForms(allowedEmails);
        this.loadState.set('ready');
        this.errorMessage.set('');
      },
      error: (error: unknown) => {
        this.loadState.set('error');
        this.showError(problemDetail(error, ADMINISTRATOR_ERROR_GENERIC));
      },
    });
  }

  private rebuildForms(allowedEmails: AdminAllowedEmail[]) {
    this.administratorForms.clear();
    for (const allowedEmail of allowedEmails) {
      this.administratorForms.set(allowedEmail.id, this.buildForm(allowedEmail));
    }
  }

  private buildForm(allowedEmail: AdminAllowedEmail): AdministratorForm {
    return new FormGroup({
      label: new FormControl(allowedEmail.label ?? '', {
        nonNullable: true,
        validators: [Validators.maxLength(120)],
      }),
      access: createAdminAccessForm(allowedEmail),
    });
  }

  private updateAllowedEmail(
    allowedEmail: AdminAllowedEmail,
    changes: Omit<AdminAllowedEmailUpdate, 'expectedUpdatedAt'>,
  ) {
    this.saved.set(false);
    const payload = { ...changes, expectedUpdatedAt: allowedEmail.updatedAt };
    this.adminApi.updateAllowedEmail(allowedEmail.id, payload).subscribe({
      next: (updated) => {
        this.allowedEmails.update((items) =>
          items.map((item) => (item.id === updated.id ? updated : item)),
        );
        this.administratorForms.set(updated.id, this.buildForm(updated));
        this.saved.set(true);
        this.errorMessage.set('');
      },
      error: (error: unknown) => this.showError(problemDetail(error, ADMINISTRATOR_ERROR_GENERIC)),
    });
  }

  private showError(message: string) {
    this.saved.set(false);
    this.errorMessage.set(message);
    window.setTimeout(() => this.errorSummary()?.nativeElement.focus());
  }
}
