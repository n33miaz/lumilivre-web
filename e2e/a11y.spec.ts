import { test, expect, type Locator, type Page } from '@playwright/test';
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

    // Uma volta completa em cada sentido: o foco nunca sai da janela. O
    // calendário faz parte da volta, embora seja montado fora dela.
    const focusIsInside = () =>
      dialog.evaluate(
        (node) =>
          node.contains(document.activeElement) ||
          !!document.activeElement?.closest('[id^="datepicker-portal-"]'),
      );
    const closeButton = dialog.getByRole('button', { name: 'Fechar modal' });

    for (const key of ['Tab', 'Shift+Tab']) {
      await closeButton.focus();
      let steps = 0;
      do {
        await page.keyboard.press(key);
        expect(await focusIsInside()).toBe(true);
        steps += 1;
      } while (
        steps < 120 &&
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

  test('capa e data do livro sao escolhidas so com o teclado', async ({
    page,
  }) => {
    // Escutado desde o inicio: ligado junto com a tecla, o Playwright as vezes
    // passa a interceptar a escolha de arquivo so depois de ela abrir.
    const chooserOpened = page.waitForEvent('filechooser');
    await injectAuthUser(page);
    await mockProtectedApis(page);
    await page.goto('/admin/books');

    const opener = page.getByRole('button', { name: 'NOVO LIVRO' });
    await opener.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Cadastrar Novo Livro' });
    await expect(dialog).toBeFocused();

    const tabTo = async (target: Locator) => {
      for (let step = 0; step < 60; step += 1) {
        await page.keyboard.press('Tab');
        if (await target.evaluate((node) => node === document.activeElement))
          return;
      }
      throw new Error('o Tab nao chegou ao controle');
    };

    // Capa: o rotulo so aparece com o mouse em cima ou com o foco no campo.
    const cover = dialog.getByLabel('Alterar Capa');
    const coverLabel = dialog.locator('label', { hasText: 'Alterar Capa' });
    await expect(coverLabel).toHaveCSS('opacity', '0');
    await tabTo(cover);
    await expect(coverLabel).toHaveCSS('opacity', '1');
    await expect(coverLabel).not.toHaveCSS('box-shadow', 'none');
    await page.keyboard.press('Enter');
    const chooser = await chooserOpened;
    await chooser.setFiles({
      name: 'capa.png',
      mimeType: 'image/png',
      buffer: Buffer.from('capa'),
    });
    await expect(dialog.getByRole('img', { name: 'Capa' })).toHaveAttribute(
      'src',
      /^blob:/,
    );

    // Atalho da busca: o foco continua na janela.
    await page.keyboard.press('Control+k');
    await expect(cover).toBeFocused();

    // Data: Tab entra no calendario, Shift+Tab volta, Enter escolhe o dia.
    const date = dialog.getByPlaceholder('dia/mês/ano');
    const calendar = page.locator('[id^="datepicker-portal-"]');
    await tabTo(date);
    await expect(calendar).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(calendar.getByRole('button').first()).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(date).toBeFocused();

    // Um ano fora da vista rola ate aparecer e fica la.
    await calendar.getByRole('button').nth(1).focus();
    await page.keyboard.press('Enter');
    const thisYear = String(new Date().getFullYear());
    await expect(
      calendar.getByRole('button', { name: thisYear, exact: true }),
    ).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Tab');
    const farYear = calendar.getByRole('button').nth(1);
    await expect(farYear).toBeFocused();
    await expect
      .poll(() => calendar.locator('.grid').evaluate((node) => node.scrollTop))
      .toBe(0);
    await expect(farYear).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(calendar.getByRole('button').nth(1)).toBeFocused();

    await tabTo(calendar.getByRole('button', { name: '15', exact: true }));
    await page.keyboard.press('Enter');
    await expect(date).toHaveValue(/^15\/\d{2}\/\d{4}$/);
    await expect(date).toBeFocused();
    await expect(calendar).toBeHidden();

    // Do ultimo dia, o Tab segue para o campo depois da data.
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(calendar).toBeVisible();
    await calendar.getByRole('button').last().focus();
    await page.keyboard.press('Tab');
    await expect(dialog.locator('#sinopse')).toBeFocused();
    await expect(calendar).toBeHidden();

    // Com o calendario aberto, o primeiro Escape fecha so o calendario.
    await page.keyboard.press('Shift+Tab');
    await expect(calendar).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(calendar).toBeHidden();
    await expect(dialog).toBeVisible();
    await expect(date).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });
});
