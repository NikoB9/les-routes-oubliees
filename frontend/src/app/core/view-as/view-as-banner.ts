import { Component, inject } from '@angular/core';

import { ViewAsStore } from './view-as.store';

@Component({
  selector: 'app-view-as-banner',
  template: `
    @if (viewAs.person(); as person) {
      <section class="banner" aria-label="Vue à la place d’un autre">
        @if (viewAs.refused()) {
          <p role="alert">
            Vous ne pouvez plus voir l’application comme <strong>{{ person.name }}</strong
            >. Revenez à votre compte pour continuer.
          </p>
        } @else {
          <p>
            Vous êtes à la place de <strong>{{ person.name }}</strong
            >. Vos actions sont réelles et l’audit garde votre nom.
          </p>
        }
        <button type="button" (click)="viewAs.leave()">Revenir à mon compte</button>
      </section>
    }
  `,
  styleUrl: './view-as-banner.css',
})
export class ViewAsBannerComponent {
  protected readonly viewAs = inject(ViewAsStore);
}
