import { AdminSession } from '../../core/auth/admin-session';
import { adminTabs, grantableAdminTabs, openAdminTabs } from './admin-tabs';

function sessionWith(overrides: Partial<AdminSession>): AdminSession {
  return {
    authenticated: true,
    email: 'admin@example.test',
    general: false,
    sections: [],
    ...overrides,
  };
}

const paths = (session: AdminSession | null) => openAdminTabs(session).map((tab) => tab.path);

describe('registre des onglets d’administration', () => {
  it('ouvre tous les onglets à un administrateur général', () => {
    expect(openAdminTabs(sessionWith({ general: true }))).toEqual(adminTabs);
  });

  it('n’ouvre que les onglets attribués, dans l’ordre du registre', () => {
    expect(paths(sessionWith({ sections: ['MAP', 'MEDIA'] }))).toEqual(['media', 'map']);
  });

  it('n’ouvre rien sans droits connus', () => {
    expect(paths(null)).toEqual([]);
    expect(paths(sessionWith({}))).toEqual([]);
  });

  it('ne rend jamais délégables le tableau de bord et les administrateurs', () => {
    const everySection = grantableAdminTabs.map((tab) => tab.section);

    expect(paths(sessionWith({ sections: everySection }))).not.toContain('dashboard');
    expect(paths(sessionWith({ sections: everySection }))).not.toContain('administrators');
    expect(paths(sessionWith({ sections: everySection }))).not.toContain('view-as');
  });

  it('ne partage ni chemin ni section entre deux onglets', () => {
    expect(new Set(adminTabs.map((tab) => tab.path)).size).toBe(adminTabs.length);
    expect(new Set(grantableAdminTabs.map((tab) => tab.section)).size).toBe(
      grantableAdminTabs.length,
    );
  });
});
