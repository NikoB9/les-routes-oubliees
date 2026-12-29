import { Component, ElementRef, afterRenderEffect, input, viewChild } from '@angular/core';

export interface LedgerFeedback {
  kind: 'error' | 'success';
  message: string;
}

/**
 * Compte rendu d'une action, placé dans la section concernée. Il prend le focus : le bouton
 * à l'origine de l'action a souvent disparu avec la ligne qu'il portait.
 */
@Component({
  selector: 'app-ledger-feedback',
  template: `
    @if (feedback(); as current) {
      <p
        #message
        tabindex="-1"
        [class]="current.kind === 'error' ? 'alert' : 'status'"
        [attr.role]="current.kind === 'error' ? 'alert' : 'status'"
      >
        {{ current.message }}
      </p>
    }
  `,
  styleUrl: '../../shared/admin-page-base.css',
  styles: `
    :host(:empty) {
      display: none;
    }

    p:focus-visible {
      outline: 3px solid #0f5f8f;
      outline-offset: 3px;
    }
  `,
})
export class LedgerFeedbackComponent {
  readonly feedback = input.required<LedgerFeedback | null>();

  private readonly message = viewChild<ElementRef<HTMLElement>>('message');

  constructor() {
    afterRenderEffect(() => {
      if (this.feedback()) {
        this.message()?.nativeElement.focus();
      }
    });
  }
}
