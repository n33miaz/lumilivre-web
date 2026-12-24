import { test, expect, type Page } from '@playwright/test';

const EMPTY_PAGE = { content: [], totalElements: 0, totalPages: 0 };
const STATS = {
  activeLoans: 0,
  overdueLoans: 0,
  completedLoans: 0,
  avgReturnDays: 0,
  pendingRequests: 0,
  waitingReservations: 0,
};

/** What the API answers on success, by path. */
const RESPONSES: Record<string, unknown> = {
  '/api/settings': {},
  '/api/readers/ranking': [
    { registrationNumber: '1', fullName: 'Leitura Exemplo', loanCount: 3 },
  ],
  '/api/courses': EMPTY_PAGE,
  '/api/academic-modules': [],
  '/api/study-shifts': [],
  '/api/dashboard/stats': STATS,
  '/api/dashboard/top-books': [],
  '/api/dashboard/loans-by-month': [],
  '/api/loan-requests/pending': [],
  '/api/books': EMPTY_PAGE,
};

/** Same split as the API: everything outside this list is staff-only. */
const READER_PATHS = [
  '/api/settings',
  '/api/readers/ranking',
  '/api/courses',
  '/api/academic-modules',
  '/api/study-shifts',
];

/**
 * Answers every API call the way the server would for the given role and
 * returns the list of paths that were refused with 403.
 */
async function mockApiAs(page: Page, role: 'LIBRARIAN' | 'READER') {
  const refused: string[] = [];

  await page.route('**/api/**', (route) => {
    const { pathname } = new URL(route.request().url());

    if (pathname === '/api/auth/login') {
      return route.fulfill({
        json: {
          id: '1',
          email: 'user@test.com',
          role,
          token: 'fake-jwt-token',
          initialPasswordChange: false,
        },
      });
    }
    if (role === 'READER' && !READER_PATHS.includes(pathname)) {
      refused.push(pathname);
      return route.fulfill({ status: 403, json: { message: 'Sem permissão' } });
    }
    return route.fulfill({ json: RESPONSES[pathname] ?? [] });
  });

  return refused;
}

async function login(page: Page) {
  await page.goto('/login');
  await page.getByLabel(/E-mail ou matrícula/i).fill('user@test.com');
  await page.getByLabel(/Senha/i).fill('pass123');
  await page.getByRole('button', { name: /ENTRAR/i }).click();
}

test('librarian signs in and works in the panel', async ({ page }) => {
  await mockApiAs(page, 'LIBRARIAN');
  await login(page);
  await page.waitForURL('**/admin/dashboard');

  const sidebar = page.locator('aside');
  for (const name of ['Livros', 'Leitores', 'Empréstimos', 'Relatórios']) {
    await expect(sidebar.getByRole('link', { name })).toBeVisible();
  }

  await sidebar.getByRole('link', { name: 'Livros' }).click();
  await page.waitForURL('**/admin/books');

  await page.reload();
  await expect(sidebar).toBeVisible();
  expect(page.url()).toContain('/admin/books');
});

test('reader signs in, stays signed in and sees no staff area', async ({
  page,
}) => {
  const refused = await mockApiAs(page, 'READER');
  await login(page);
  await page.waitForURL('**/admin/ranking');

  await expect(
    page.getByRole('heading', { name: 'Classificação dos Leitores' }),
  ).toBeVisible();
  const sidebar = page.locator('aside');
  await expect(sidebar.getByRole('link', { name: 'Livros' })).toHaveCount(0);

  await page.goto('/admin/books');
  await page.waitForURL('**/admin/ranking');
  await expect(
    page.getByRole('heading', { name: 'Classificação dos Leitores' }),
  ).toBeVisible();

  await page.waitForLoadState('networkidle');
  expect(page.url()).toContain('/admin/ranking');
  expect(refused).toEqual([]);
});

test('a tab that ends its session leaves the other one signed in', async ({
  page: librarianTab,
  context,
}) => {
  const readerTab = await context.newPage();
  await mockApiAs(readerTab, 'READER');
  await login(readerTab);
  await readerTab.waitForURL('**/admin/ranking');

  await mockApiAs(librarianTab, 'LIBRARIAN');
  await login(librarianTab);
  await librarianTab.waitForURL('**/admin/dashboard');

  await readerTab.route('**/api/readers/ranking**', (route) =>
    route.fulfill({ status: 401, json: {} }),
  );
  await readerTab.reload();
  await readerTab.waitForURL('**/login');

  await librarianTab.reload();
  await expect(
    librarianTab.locator('aside').getByRole('link', { name: 'Livros' }),
  ).toBeVisible();
  expect(librarianTab.url()).toContain('/admin/dashboard');
});
