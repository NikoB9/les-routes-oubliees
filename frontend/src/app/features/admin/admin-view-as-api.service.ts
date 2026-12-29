import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { PortalAccessMode } from '../../core/portal/portal.models';

export interface AdminViewAsPerson {
  id: string;
  email: string;
  adminLabel: string | null;
  adventurerName: string | null;
  accessMode: PortalAccessMode;
  adminLevel: 'NONE' | 'LIMITED' | 'GENERAL';
}

@Injectable({ providedIn: 'root' })
export class AdminViewAsApiService {
  private readonly http = inject(HttpClient);

  listPeople() {
    return this.http.get<AdminViewAsPerson[]>('/api/admin/view-as');
  }

  start(personId: string) {
    return this.http.post<AdminViewAsPerson>('/api/admin/view-as', { personId });
  }
}
