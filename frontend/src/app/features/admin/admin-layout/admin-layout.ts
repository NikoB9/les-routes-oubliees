import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { AdminAuthService } from '../../../core/auth/admin-auth.service';
import { openAdminTabs } from '../admin-tabs';

@Component({
  selector: 'app-admin-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './admin-layout.html',
  styleUrl: './admin-layout.css',
})
export class AdminLayoutShell {
  protected readonly session = inject(AdminAuthService).session;
  protected readonly tabs = computed(() => openAdminTabs(this.session()));
}
