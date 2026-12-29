import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';

async function seriousAccessibilityViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return results.violations.filter((violation) =>
    ['serious', 'critical'].includes(violation.impact ?? ''),
  );
}

const homeMessage = {
  id: 'home-message-e2e',
  title: 'Parchemin E2E',
  contentMarkdown: 'Message de départ',
  importance: 'INFORMATION',
  status: 'PUBLISHED',
  active: false,
  countdownEnabled: false,
  endsAt: null,
  expiredMessage: null,
  lastModifiedBy: 'admin@example.test',
  createdAt: '2026-09-14T10:00:00Z',
  updatedAt: '2026-09-14T10:00:00Z',
};

const siteSettings = {
  id: 'settings-e2e',
  siteName: 'Les Routes Oubliées',
  subtitle: null,
  logoPath: null,
  timezone: 'Europe/Paris',
  status: 'ONLINE',
  maintenanceMessage: null,
  accessibilityInformationMarkdown: '',
  updatedBy: 'admin@example.test',
  createdAt: '2026-09-14T10:00:00Z',
  updatedAt: '2026-09-14T10:00:00Z',
};

const company = {
  id: 'company-e2e',
  name: 'Compagnie E2E',
  emblemPath: null,
  imageAlt: null,
  shortDescription: 'Compagnie de test',
  longDescriptionMarkdown: 'Présentation de test',
  active: true,
  createdAt: '2026-09-14T10:00:00Z',
  updatedAt: '2026-09-14T10:00:00Z',
};

const administrators = [
  {
    id: 'administrator-general',
    email: 'admin@example.test',
    label: 'Organisation',
    active: true,
    general: true,
    sections: [],
    createdAt: '2026-09-14T10:00:00Z',
    updatedAt: '2026-09-14T10:00:00Z',
  },
  {
    id: 'administrator-limited',
    email: 'limite@example.test',
    label: null,
    active: true,
    general: false,
    sections: ['MAP', 'MEDIA'],
    createdAt: '2026-09-14T10:00:00Z',
    updatedAt: '2026-09-14T10:00:00Z',
  },
];

const aurelune = { participantId: 'p-1', name: 'Aurelune' };
const baldric = { participantId: 'p-2', name: 'Baldric' };
const odile = { participantId: 'p-3', name: 'Odile' };
const ledger = {
  totalCents: 3000,
  balances: [
    { ...aurelune, paidCents: 3000, owedCents: 1000, balanceCents: 2000 },
    { ...baldric, paidCents: 0, owedCents: 2000, balanceCents: -2000 },
  ],
  transfers: [{ from: baldric, to: aurelune, amountCents: 2000 }],
  pendingRepayments: [
    { id: 'repayment-1', from: odile, to: aurelune, amountCents: 700, declaredOn: '2026-12-29' },
  ],
  participants: [
    { id: 'p-1', name: 'Aurelune', adventurerId: 'adventurer-1', hidden: false, removable: false },
    { id: 'p-2', name: 'Baldric', adventurerId: 'adventurer-2', hidden: true, removable: false },
    { id: 'p-3', name: 'Odile', adventurerId: null, hidden: false, removable: true },
  ],
  expenses: [
    {
      id: 'expense-1',
      label: 'Auberge',
      amountCents: 3000,
      paidBy: aurelune,
      spentOn: '2026-12-20',
      splitMode: 'SHARES',
      splits: [
        { ...aurelune, shares: 1, owedCents: 1000 },
        { ...baldric, shares: 2, owedCents: 2000 },
      ],
      updatedAt: '2026-12-20T10:00:00Z',
    },
  ],
  settlements: [
    { id: 'settlement-1', from: baldric, to: aurelune, amountCents: 500, settledOn: '2026-12-22' },
  ],
};

async function fulfillJson(route: Route, body: unknown) {
  await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/admin/**', async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    const responses: Readonly<Record<string, unknown>> = {
      '/api/admin/me': {
        authenticated: true,
        email: 'admin@example.test',
        general: true,
        sections: [],
      },
      '/api/admin/group': company,
      '/api/admin/adventurers': [],
      '/api/admin/map-views': [],
      '/api/admin/map-markers': [],
      '/api/admin/quest-tabs': [],
      '/api/admin/media': [],
      '/api/admin/allowed-emails': administrators,
      '/api/admin/view-as': [
        {
          id: 'person-1',
          email: 'limite@example.test',
          adminLabel: null,
          adventurerName: 'Baldric',
          accessMode: 'ADVENTURER',
          adminLevel: 'LIMITED',
        },
      ],
      '/api/admin/audit-logs': [
        {
          id: 'audit-e2e',
          actorEmail: 'admin@example.test',
          impersonatedBy: null,
          action: 'QUEST_PUBLISHED',
          entityType: 'QUEST',
          entityId: 'QUEST_1',
          summary: 'Quête publiée',
          createdAt: '2026-09-14T10:00:00Z',
        },
      ],
      '/api/admin/settings': siteSettings,
      '/api/admin/radar/settings': { treasureVisible: false, treasure: null },
      '/api/admin/radar/points': [],
      '/api/admin/portal-identities': [],
      '/api/admin/ledger': ledger,
    };

    if (!(pathname in responses)) {
      await route.fulfill({ status: 404, contentType: 'application/problem+json', body: '{}' });
      return;
    }
    await fulfillJson(route, responses[pathname]);
  });
});

test('@a11y admin dashboard is lazy-loaded and has no serious accessibility violations', async ({ page }) => {
  await page.route('**/api/admin/dashboard', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        activeHomeMessageTitle: 'Parchemin E2E',
        activeMapVisionName: 'Carte E2E',
        activeCompanyName: 'Compagnie E2E',
        visibleAdventurerCount: 5,
        visibleQuestCount: 2,
        mediaCount: 1,
        activeAdministratorCount: 1,
        latestAuditLogs: [],
      }),
    });
  });

  await page.goto('/admin/dashboard', { waitUntil: 'domcontentloaded' });

  await expect(page.getByRole('heading', { level: 1, name: 'Tableau de bord' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Tableau de bord' })).toHaveAttribute(
    'aria-current',
    'page',
  );

  expect(await seriousAccessibilityViolations(page)).toEqual([]);
});

test('@a11y home editor exposes validation, media insertion and deletion confirmation', async ({
  page,
}) => {
  let deleteRequests = 0;
  await page.route('**/api/admin/home/messages', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([homeMessage]),
    });
  });
  await page.route('**/api/admin/settings', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(siteSettings),
    });
  });
  await page.route('**/api/admin/media', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          id: 'media-e2e',
          originalFilename: 'carte.webp',
          url: '/assets/maps/map-hidden.png',
          mimeType: 'image/webp',
          sizeBytes: 1024,
          width: 800,
          height: 600,
          altText: 'Carte secrète',
          createdAt: '2026-09-14T10:00:00Z',
          createdBy: 'admin@example.test',
        },
      ]),
    });
  });
  await page.route('**/api/admin/home/messages/home-message-e2e', async (route) => {
    if (route.request().method() === 'DELETE') {
      deleteRequests += 1;
    }
    await route.fulfill({ status: 204 });
  });

  await page.goto('/admin/home', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { level: 1, name: "Parchemins d'accueil" })).toBeVisible();
  expect(await seriousAccessibilityViolations(page)).toEqual([]);

  await page.getByRole('button', { name: 'Image', exact: true }).click();
  const imageDialog = page.getByRole('dialog', { name: 'Insérer une image' });
  await expect(imageDialog).toBeVisible();
  expect(await seriousAccessibilityViolations(page)).toEqual([]);
  await imageDialog.getByRole('button', { name: /carte\.webp/i }).click();
  await imageDialog.getByRole('button', { name: "Insérer l’image" }).click();
  await expect(page.locator('#home-content')).toHaveValue(/!\[Carte secrète\]/);

  await page.getByRole('button', { name: 'Nouveau', exact: true }).click();
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  const errorSummary = page.locator('#home-error-summary');
  await expect(errorSummary).toBeFocused();
  await expect(page.locator('#home-title')).toHaveAttribute('aria-invalid', 'true');
  expect(await seriousAccessibilityViolations(page)).toEqual([]);

  await page.getByRole('button', { name: /Parchemin E2E/ }).first().click();
  const deleteButton = page.getByRole('button', { name: 'Supprimer Parchemin E2E' });
  await deleteButton.click();
  const deleteDialog = page.getByRole('dialog', { name: 'Supprimer ce parchemin ?' });
  await expect(deleteDialog).toBeVisible();
  await deleteDialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(deleteDialog).not.toBeVisible();
  await expect(deleteButton).toBeFocused();
  expect(deleteRequests).toBe(0);
});

const remainingAdminPages = [
  ['/admin/group', 'Compagnie'],
  ['/admin/adventurers', 'Aventuriers'],
  ['/admin/map', 'Carte'],
  ['/admin/notebook', 'Gestion des quêtes'],
  ['/admin/media', 'Médiathèque'],
  ['/admin/administrators', 'Administrateurs autorisés'],
  ['/admin/view-as', "Voir l'application comme un autre"],
  ['/admin/audit', "Journal d'audit"],
  ['/admin/settings', 'Paramètres du site'],
  ['/admin/radar', 'Radar'],
  ['/admin/portal', 'Identités du portail'],
  ['/admin/ledger', 'Compta de la Compagnie'],
] as const;

for (const [path, heading] of remainingAdminPages) {
  test(`@a11y ${path} has no serious accessibility violations once loaded`, async ({ page }) => {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();

    if (path === '/admin/settings') {
      await expect(page.getByRole('textbox', { name: 'Fuseau horaire (obligatoire)' })).toBeVisible();
      await expect(page.getByRole('combobox', { name: 'État du site' })).toBeVisible();
    }
    if (path === '/admin/view-as') {
      await expect(page.getByRole('button', { name: 'Voir comme Baldric' })).toBeVisible();
    }
    if (path === '/admin/audit') {
      await expect(page.locator('.audit-list strong')).toHaveText('Quête publiée');
      await expect(page.locator('.audit-list small')).toContainText('Quête QUEST_1');
    }

    expect(await seriousAccessibilityViolations(page)).toEqual([]);
  });
}

test('@a11y administrators page restricts a new administrator to chosen tabs', async ({ page }) => {
  await page.goto('/admin/administrators', { waitUntil: 'domcontentloaded' });
  const form = page.getByRole('form', { name: 'Ajouter un administrateur' });
  const limitedTabs = page
    .getByRole('listitem')
    .filter({ hasText: 'limite@example.test' })
    .getByRole('group', { name: 'Onglets ouverts (au moins un)' });

  await expect(limitedTabs.getByRole('checkbox', { name: 'Carte' })).toBeChecked();
  await expect(limitedTabs.getByRole('checkbox', { name: 'Audit' })).not.toBeChecked();

  await form.getByLabel('Email administrateur vérifié (obligatoire)').fill('nouveau@example.test');
  await form.getByRole('button', { name: 'Ajouter l’administrateur' }).click();
  await expect(page.locator('#administrators-error-summary')).toBeFocused();
  await expect(form.getByRole('group', { name: 'Onglets ouverts (au moins un)' })).toHaveAccessibleDescription(
    /Cochez au moins un onglet/,
  );
  expect(await seriousAccessibilityViolations(page)).toEqual([]);

  await form.getByRole('radio', { name: /Administrateur général/ }).check();
  await expect(form.getByRole('checkbox')).toHaveCount(0);
});

test('@a11y a limited administrator only reaches the tabs opened to them', async ({ page }) => {
  await page.route('**/api/admin/me', (route) =>
    fulfillJson(route, {
      authenticated: true,
      email: 'limite@example.test',
      general: false,
      sections: ['MAP', 'MEDIA'],
    }),
  );

  await page.goto('/admin', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/admin\/media$/);
  const navigation = page.getByRole('navigation', { name: 'Navigation administration' });
  await expect(navigation.getByRole('link')).toHaveText(['Médias', 'Carte']);

  await page.goto('/admin/administrators', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/admin\/forbidden$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Onglet non ouvert' })).toBeVisible();
  expect(await seriousAccessibilityViolations(page)).toEqual([]);

  await page.getByRole('link', { name: 'Revenir à mes onglets d\'administration' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Médiathèque' })).toBeVisible();
});

test('@a11y ledger settles a proposed transfer once and reports invalid expenses', async ({ page }) => {
  const settlements: unknown[] = [];
  await page.route('**/api/admin/ledger/settlements', async (route) => {
    settlements.push(route.request().postDataJSON());
    await fulfillJson(route, { ...ledger, transfers: [] });
  });
  await page.goto('/admin/ledger', { waitUntil: 'domcontentloaded' });

  const form = page.getByRole('form', { name: 'Ajouter une dépense' });
  await form.getByLabel('Montant en euros').fill('30,00');
  await form.getByRole('radio', { name: 'Montants exacts' }).check();
  await form.getByLabel('Montant dû par Aurelune, en euros').fill('12,50');
  await expect(form.getByText(/Reste à répartir : 17,50/)).toBeVisible();
  await form.getByRole('button', { name: 'Ajouter la dépense' }).click();
  await expect(page.getByRole('alert')).toBeFocused();
  await expect(form.getByLabel('Libellé')).toHaveAttribute('aria-invalid', 'true');
  expect(await seriousAccessibilityViolations(page)).toEqual([]);

  await page.setViewportSize({ width: 320, height: 720 });
  await form.getByRole('checkbox', { name: 'Baldric' }).uncheck();
  // Un nom décoché garde la largeur de sa ligne au lieu de s'écrire lettre par lettre.
  expect((await form.locator('.people .choice', { hasText: 'Baldric' }).boundingBox())?.height).toBeLessThan(60);

  const settle = page.getByRole('button', {
    name: /Marquer comme remboursé : Baldric doit 20,00\s€ à Aurelune/,
  });
  await settle.click();
  const dialog = page.getByRole('dialog', { name: 'Marquer comme remboursé ?' });
  await expect(dialog.getByRole('button', { name: 'Annuler' })).toBeFocused();
  expect(await seriousAccessibilityViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(settle).toBeFocused();
  expect(settlements).toHaveLength(0);

  await settle.click();
  await dialog.getByRole('button', { name: 'Inscrire le remboursement' }).click();
  await expect(page.getByText('Remboursement de Baldric à Aurelune inscrit.')).toBeFocused();
  await expect(settle).toHaveCount(0);
  expect(settlements).toHaveLength(1);
});
