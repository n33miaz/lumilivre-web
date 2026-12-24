import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function injectAuthUser(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem(
      'user',
      JSON.stringify({
        id: 1,
        email: 'admin@test.com',
        role: 'ADMIN',
        token: 'fake-jwt-token',
        isInitialPassword: false,
      }),
    );
  });
}

async function mockProtectedApis(page: Page) {
  await page.route('**/api/dashboard/stats', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        activeLoans: 0,
        overdueLoans: 0,
        completedLoans: 0,
        avgReturnDays: 0,
        pendingRequests: 0,
        waitingReservations: 0,
      }),
    }),
  );
  await page.route('**/api/dashboard/top-books', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([]),
    }),
  );
  await page.route('**/api/dashboard/loans-by-month', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([]),
    }),
  );
  await page.route('**/api/readers**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ content: [], totalElements: 0, totalPages: 0 }),
    }),
  );
  await page.route('**/api/books**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ content: [], totalElements: 0, totalPages: 0 }),
    }),
  );
  await page.route('**/api/loans**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(0),
    }),
  );
  await page.route('**/api/loan-requests**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([]),
    }),
  );
  await page.route('**/api/courses**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ content: [] }),
    }),
  );
  await page.route('**/api/study-shifts', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([]),
    }),
  );
  await page.route('**/api/academic-modules', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([]),
    }),
  );
  await page.route('**/api/metadata/enums/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([]),
    }),
  );
}

async function expectNoCriticalA11yViolations(page: Page, selector = 'html') {
  const results = await new AxeBuilder({ page }).include(selector).analyze();
  const criticalViolations = results.violations.filter(
    (violation) => violation.impact === 'critical',
  );

  expect(criticalViolations).toEqual([]);
}

test.describe('Acessibilidade critica', () => {
  test('Landing publica nao deve ter violacoes criticas', async ({ page }) => {
    await page.goto('/');

    await expectNoCriticalA11yViolations(page);
  });

  test('Login nao deve ter violacoes criticas', async ({ page }) => {
    await page.goto('/login');

    await expectNoCriticalA11yViolations(page);
  });

  const protectedPages = [
    '/admin/dashboard',
    '/admin/books',
    '/admin/readers',
    '/admin/loans',
  ] as const;

  for (const path of protectedPages) {
    test(`${path} nao deve ter violacoes criticas`, async ({ page }) => {
      await injectAuthUser(page);
      await mockProtectedApis(page);

      await page.goto(path);
      await expect(page.locator('aside')).toBeVisible({ timeout: 5000 });

      await expectNoCriticalA11yViolations(page);
    });
  }

  test('janela de cadastro funciona so com o teclado', async ({ page }) => {
    await injectAuthUser(page);
    await mockProtectedApis(page);
    await page.goto('/admin/readers');

    const opener = page.getByRole('button', { name: 'Novo leitor' });
    await opener.focus();
    await page.keyboard.press('Enter');

    const dialog = page.getByRole('dialog', {
      name: 'Cadastrar Novo Leitor',
    });
    await expect(dialog).toBeFocused();
    await expectNoCriticalA11yViolations(page, '[role="dialog"]');

    // Uma volta completa em cada sentido: o foco nunca sai da janela.
    const focusIsInside = () =>
      dialog.evaluate((node) => node.contains(document.activeElement));
    const closeButton = dialog.getByRole('button', { name: 'Fechar modal' });

    for (const key of ['Tab', 'Shift+Tab']) {
      await closeButton.focus();
      let steps = 0;
      do {
        await page.keyboard.press(key);
        expect(await focusIsInside()).toBe(true);
        steps += 1;
      } while (
        steps < 60 &&
        !(await closeButton.evaluate((node) => node === document.activeElement))
      );
      await expect(closeButton).toBeFocused();
      expect(steps).toBeGreaterThan(5);
    }

    // Com uma lista aberta, o primeiro Escape fecha a lista; o segundo, a janela.
    const select = dialog.locator('[aria-haspopup="listbox"]:enabled').first();
    await select.focus();
    await page.keyboard.press('Enter');
    await expect(select).toHaveAttribute('aria-expanded', 'true');
    // A busca da lista recebe o foco um quadro depois de abrir.
    await expect(page.locator('input:focus')).toHaveAttribute(
      'placeholder',
      'Buscar',
    );
    await page.keyboard.press('Escape');
    await expect(select).toHaveAttribute('aria-expanded', 'false');
    await expect(dialog).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });
});
