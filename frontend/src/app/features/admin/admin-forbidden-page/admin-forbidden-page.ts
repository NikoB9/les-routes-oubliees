import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AdminAuthService } from '../../../core/auth/admin-auth.service';

@Component({
  selector: 'app-admin-forbidden-page',
  imports: [RouterLink],
  templateUrl: './admin-forbidden-page.html',
  styleUrl: './admin-forbidden-page.css',
})
export class AdminForbiddenPage {
  /** Présente lorsqu'un administrateur reconnu demande un onglet qui ne lui est pas ouvert. */
  protected readonly session = inject(AdminAuthService).session;
}
