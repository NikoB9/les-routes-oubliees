import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { ViewAsStore } from '../../../../core/view-as/view-as.store';
import { LoadingIndicatorComponent } from '../../../../shared/components/loading-indicator/loading-indicator';
import { AdminViewAsApiService, AdminViewAsPerson } from '../../admin-view-as-api.service';
import { problemDetail } from '../../shared/problem-detail';

const ADMIN_LEVELS: Readonly<Record<AdminViewAsPerson['adminLevel'], string | null>> = {
  NONE: null,
  LIMITED: 'administrateur limité',
  GENERAL: 'administrateur général',
};

const ACCESS_MODES: Readonly<Record<AdminViewAsPerson['accessMode'], string>> = {
  ADVENTURER: 'aventurier',
  GUEST: 'invité',
  UNASSIGNED: 'personnage non choisi',
};

@Component({
  selector: 'app-admin-view-as-page',
  imports: [LoadingIndicatorComponent],
  templateUrl: './admin-view-as-page.html',
  styleUrls: ['../../shared/admin-page-base.css', './admin-view-as-page.css'],
})
export class AdminViewAsPage {
  private readonly api = inject(AdminViewAsApiService);
  private readonly viewAs = inject(ViewAsStore);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly people = signal<AdminViewAsPerson[] | null>(null);
  protected readonly errorMessage = signal('');
  protected readonly starting = signal(false);

  constructor() {
    this.load();
  }

  protected load(): void {
    this.errorMessage.set('');
    this.api
      .listPeople()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (people) => this.people.set(people),
        error: (error: unknown) =>
          this.errorMessage.set(problemDetail(error, 'Impossible de charger les personnes.')),
      });
  }

  protected nameOf(person: AdminViewAsPerson): string {
    return person.adventurerName ?? person.adminLabel ?? person.email;
  }

  protected describe({ adminLevel, accessMode }: AdminViewAsPerson): string {
    return [ACCESS_MODES[accessMode], ADMIN_LEVELS[adminLevel]].filter(Boolean).join(', ');
  }

  protected start(person: AdminViewAsPerson): void {
    if (this.starting()) {
      return;
    }
    this.starting.set(true);
    this.errorMessage.set('');
    this.api
      .start(person.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (started) =>
          this.viewAs.enter(
            { id: started.id, name: this.nameOf(started) },
            started.adminLevel === 'NONE' ? '/' : '/admin',
          ),
        error: (error: unknown) => {
          this.starting.set(false);
          this.errorMessage.set(problemDetail(error, 'Impossible d’ouvrir cette vue.'));
        },
      });
  }
}
