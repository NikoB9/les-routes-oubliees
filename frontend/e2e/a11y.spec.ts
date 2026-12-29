import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const publicRoutes = ['/', '/map', '/notebook', '/ledger'];

const ledgerSummary = {
  viewerParticipantId: 'p-2',
  totalCents: 3750,
  balances: [
    { participantId: 'p-1', name: 'Aurelune', paidCents: 3750, owedCents: 2500, balanceCents: 1250 },
    { participantId: 'p-2', name: 'Baldric', paidCents: 0, owedCents: 1250, balanceCents: -1250 },
    { participantId: 'p-3', name: 'Edda', paidCents: 0, owedCents: 0, balanceCents: 0 },
  ],
  transfers: [
    {
      from: { participantId: 'p-2', name: 'Baldric' },
      to: { participantId: 'p-1', name: 'Aurelune' },
      amountCents: 1250,
    },
  ],
  pendingRepayments: [],
};

for (const route of publicRoutes) {
  test(`@a11y ${route} has no serious accessibility violations`, async ({ page }) => {
    await page.route('**/api/portal/me', async (request) => {
      await request.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          identity: {
            id: 'identity-e2e',
            accessMode: 'ADVENTURER',
            adventurerId: 'adventurer-e2e',
            displayName: 'Aurelune',
            avatarPath: null,
            selectedAt: '2026-08-05T12:00:00Z',
          },
          availableAdventurers: [],
          guestAvailable: false,
          canAccessAdmin: false,
        }),
      });
    });

    await page.route('**/api/ledger/summary', (request) =>
      request.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(ledgerSummary),
      }),
    );

    await page.goto(route);
    if (route === '/ledger') {
      await expect(page.getByRole('table', { name: /Solde de chaque participant/ })).toBeVisible();
      await expect(page.getByRole('button', { name: "J'ai remboursé Aurelune" })).toBeVisible();
    }

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();

    const seriousViolations = results.violations.filter((violation) =>
      ['serious', 'critical'].includes(violation.impact ?? ''),
    );

    expect(seriousViolations).toEqual([]);
  });
}

test('@a11y /ledger and the five-entry navigation fit a 320px screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.route('**/api/ledger/summary', (request) =>
    request.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(ledgerSummary),
    }),
  );
  await page.goto('/ledger');
  await expect(page.getByText('Baldric doit 12,50 € à Aurelune')).toBeVisible();

  const entries = page.getByRole('navigation', { name: 'Navigation principale mobile' }).getByRole('link');
  await expect(entries).toHaveCount(5);
  const tops = await entries.evaluateAll((links) => links.map((link) => link.getBoundingClientRect().top));
  expect(new Set(tops).size).toBe(1);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test('@a11y /ledger explains that the accounts are unavailable offline', async ({ page }) => {
  await page.route('**/api/ledger/summary', (request) => request.abort('internetdisconnected'));
  await page.goto('/ledger');

  await expect(page.getByRole('alert')).toContainText('Vous êtes hors ligne');
  await expect(page.getByRole('button', { name: 'Réessayer' })).toBeVisible();
});

for (const width of [320, 1280]) {
  test(`@a11y the view-as banner stays visible and usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.addInitScript(() =>
      sessionStorage.setItem('lro-view-as', JSON.stringify({ id: 'person-e2e', name: 'Baldric' })),
    );
    await page.route('**/api/ledger/summary', (request) =>
      request.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(ledgerSummary),
      }),
    );
    const summaryRequest = page.waitForRequest('**/api/ledger/summary');
    await page.goto('/ledger');
    expect((await summaryRequest).headers()['x-lro-view-as']).toBe('person-e2e');

    const banner = page.getByRole('region', { name: 'Vue à la place d’un autre' });
    const leave = banner.getByRole('button', { name: 'Revenir à mon compte' });
    await expect(banner).toContainText('Baldric');
    for (const top of [0, 100_000]) {
      await page.evaluate((y) => window.scrollTo(0, y), top);
      await expect(leave).toBeInViewport({ ratio: 1 });
      await leave.click({ trial: true });
    }

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      results.violations.filter(({ impact }) => ['serious', 'critical'].includes(impact ?? '')),
    ).toEqual([]);
  });
}
