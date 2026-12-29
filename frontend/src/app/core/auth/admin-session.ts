/** Onglets délégables à un administrateur limité, tels que nommés par l'API. */
export type AdminSection =
  | 'NOTEBOOK'
  | 'MEDIA'
  | 'AUDIT'
  | 'RADAR'
  | 'PORTAL'
  | 'HOME'
  | 'GROUP'
  | 'ADVENTURERS'
  | 'MAP'
  | 'SETTINGS'
  | 'LEDGER';

export interface AdminSession {
  authenticated: boolean;
  email: string | null;
  /** Un administrateur général ouvre tous les onglets : sa liste de sections est vide. */
  general: boolean;
  sections: readonly AdminSection[];
}
