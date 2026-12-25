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
    const chosenYear = calendar.getByRole('button', {
      name: thisYear,
      exact: true,
    });
    await expect(chosenYear).toBeFocused();
    await expect(chosenYear).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Home');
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

  test('listas e limpar selecao funcionam so com o teclado', async ({
    page,
  }) => {
    await injectAuthUser(page);
    await mockProtectedApis(page);
    await page.route('**/api/courses**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          content: [
            { id: 1, name: 'Curso A' },
            { id: 2, name: 'Curso B' },
          ],
        }),
      }),
    );
    await page.goto('/admin/readers');

    // Dois campos vizinhos: o de busca (curso) e a lista simples (turno).
    const checkFields = async (scope: Locator, courseIndex: number) => {
      const fields = scope.locator('[aria-haspopup="listbox"]');
      const course = fields.nth(courseIndex);
      const shift = fields.nth(courseIndex + 1);
      const clear = scope.getByRole('button', { name: 'Limpar seleção' });

      // Sem valor, o Tab vai direto ao campo seguinte.
      await course.focus();
      await page.keyboard.press('Tab');
      await expect(shift).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(course).toBeFocused();

      for (const key of ['Enter', 'Space']) {
        await page.keyboard.press('Enter');
        await expect(page.locator('input:focus')).toHaveAttribute(
          'placeholder',
          'Buscar',
        );
        await page.keyboard.type('Curso B');
        await page.keyboard.press('Enter');
        await expect(course).toHaveText('Curso B');
        await expect(course).toBeFocused();

        // Com valor, o botao de limpar vem entre os dois campos.
        await page.keyboard.press('Tab');
        await expect(clear).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(shift).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(clear).toBeFocused();
        await page.keyboard.press(key);
        await expect(clear).toBeHidden();
        await expect(course).toBeFocused();
        await expect(course).toHaveAttribute('aria-expanded', 'false');
        await expect(scope).toBeVisible();
      }

      // O Tab dado na busca aberta segue a partir do campo.
      await page.keyboard.press('Enter');
      await expect(page.locator('input:focus')).toBeVisible();
      await page.keyboard.press('Tab');
      await expect(shift).toBeFocused();
    };

    // Fora de uma janela: o painel de filtros.
    await page.locator('#filter-toggle-button').click();
    const panel = page.locator('#filter-panel-portal');
    await checkFields(panel, 1);
    // Do ultimo controle do painel, o Tab nao entra em nenhuma lista fechada.
    await panel.getByRole('button').last().focus();
    for (let step = 0; step < 5; step += 1) {
      await page.keyboard.press('Tab');
      expect(
        await page.evaluate(
          () => !!document.activeElement?.closest('[id^="dropdown-portal-"]'),
        ),
      ).toBe(false);
    }
    await page.locator('#filter-toggle-button').click();
    await expect(panel).toBeHidden();

    // Dentro de uma janela: o cadastro.
    await page.getByRole('button', { name: 'Novo leitor' }).click();
    const dialog = page.getByRole('dialog', { name: 'Cadastrar Novo Leitor' });
    await expect(dialog).toBeFocused();
    await checkFields(dialog, 0);

    // O icone abre, fecha e abre de novo o calendario, com o mouse.
    const date = dialog.getByPlaceholder('dia/mês/ano').first();
    const icon = date.locator('xpath=following-sibling::div');
    const calendar = page.locator('[id^="datepicker-portal-"].visible');
    for (const open of [1, 0, 1]) {
      await icon.click();
      await expect(calendar).toHaveCount(open);
      await expect(date).toBeFocused();
    }
  });
});
