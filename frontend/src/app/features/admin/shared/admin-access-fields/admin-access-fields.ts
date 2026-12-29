import { ChangeDetectorRef, Component, effect, inject, input } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';

import { AdminSection } from '../../../../core/auth/admin-session';
import { AdminAccess } from '../../admin-api.models';
import { grantableAdminTabs } from '../../admin-tabs';

export type AdminAccessForm = FormGroup<{
  general: FormControl<boolean>;
  sections: FormControl<readonly AdminSection[]>;
}>;

/** Sans accès fourni, le formulaire part du moindre privilège : limité, aucun onglet. */
export function createAdminAccessForm(
  access: AdminAccess = { general: false, sections: [] },
): AdminAccessForm {
  return new FormGroup(
    {
      general: new FormControl(access.general, { nonNullable: true }),
      sections: new FormControl<readonly AdminSection[]>(access.sections, { nonNullable: true }),
    },
    { validators: requireSectionWhenLimited },
  );
}

/** Les onglets cochés avant de choisir « général » restent dans le formulaire, pas dans l'envoi. */
export function readAdminAccess(form: AdminAccessForm): AdminAccess {
  const { general, sections } = form.getRawValue();
  return { general, sections: general ? [] : sections };
}

function requireSectionWhenLimited(control: AbstractControl): ValidationErrors | null {
  const { general, sections } = (control as AdminAccessForm).getRawValue();
  return general || sections.length > 0 ? null : { sectionRequired: true };
}

@Component({
  selector: 'app-admin-access-fields',
  imports: [ReactiveFormsModule],
  templateUrl: './admin-access-fields.html',
  styleUrls: ['../admin-page-base.css', './admin-access-fields.css'],
})
export class AdminAccessFieldsComponent {
  readonly form = input.required<AdminAccessForm>();
  readonly legend = input.required<string>();
  readonly idPrefix = input.required<string>();

  protected readonly tabs = grantableAdminTabs;

  constructor() {
    const changeDetector = inject(ChangeDetectorRef);
    // L'état d'un formulaire n'est pas un signal : la page peut le valider ou le réinitialiser
    // sans qu'aucune entrée de ce composant ne change.
    effect((onCleanup) => {
      const subscription = this.form().events.subscribe(() => changeDetector.markForCheck());
      onCleanup(() => subscription.unsubscribe());
    });
  }

  protected toggleSection(section: AdminSection, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const control = this.form().controls.sections;
    // L'ordre du registre, et non celui des clics, pour un envoi stable.
    control.setValue(
      this.tabs
        .map((tab) => tab.section)
        .filter((item) => (item === section ? checked : control.value.includes(item))),
    );
    control.markAsTouched();
  }
}
