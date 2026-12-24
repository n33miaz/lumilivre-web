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
  '/api/users/me/complete-tour',
];

type Role = 'ADMIN' | 'LIBRARIAN' | 'READER';

/**
 * Answers every API call the way the server would for the given role and
 * returns the list of paths that were refused with 403.
 */
async function mockApiAs(page: Page, role: Role, account: object = {}) {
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
          ...account,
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

const NEW_ACCOUNT = { guidedTourCompleted: false };

const tourOf = (page: Page) => page.getByRole('dialog');

/** Walks the tour to its last step and returns the text of every step. */
async function readTour(page: Page) {
  const tour = tourOf(page);
  const next = tour.getByRole('button', { name: 'Próximo' });
  await expect(tour).toBeVisible();

  const steps = [await tour.innerText()];
  while (await next.isVisible()) {
    await next.click();
    steps.push(await tour.innerText());
  }
  return steps.join('\n');
}

const STAFF_PAGES = 'Início, Livros, Leitores, Empréstimos';
const LIBRARY_TYPE = 'tipo de biblioteca';

for (const { role, home, staffPages, libraryType } of [
  { role: 'ADMIN', home: 'dashboard', staffPages: true, libraryType: true },
  { role: 'LIBRARIAN', home: 'dashboard', staffPages: true, libraryType: false },
  { role: 'READER', home: 'ranking', staffPages: false, libraryType: false },
] as const) {
  test(`the tour shows ${role} only what the role can open`, async ({
    page,
  }) => {
    await mockApiAs(page, role, NEW_ACCOUNT);
    await login(page);
    await page.waitForURL(`**/admin/${home}`);

    const text = await readTour(page);

    expect(text.includes(STAFF_PAGES)).toBe(staffPages);
    expect(text.includes(LIBRARY_TYPE)).toBe(libraryType);
  });
}

test('a finished tour stays closed in the other tabs of the account', async ({
  page: firstTab,
  context,
}) => {
  const secondTab = await context.newPage();
  for (const tab of [firstTab, secondTab]) {
    await mockApiAs(tab, 'READER', NEW_ACCOUNT);
    await login(tab);
    await tab.waitForURL('**/admin/ranking');
    await expect(tourOf(tab)).toBeVisible();
  }

  await readTour(secondTab);
  await tourOf(secondTab).getByRole('button', { name: 'Concluir' }).click();
  await expect(tourOf(secondTab)).toHaveCount(0);

  await firstTab.reload();
  await expect(
    firstTab.getByRole('heading', { name: 'Classificação dos Leitores' }),
  ).toBeVisible();
  await expect(tourOf(firstTab)).toHaveCount(0);

  const otherAccountTab = await context.newPage();
  await mockApiAs(otherAccountTab, 'READER', { ...NEW_ACCOUNT, id: '2' });
  await login(otherAccountTab);
  await otherAccountTab.waitForURL('**/admin/ranking');
  await expect(tourOf(otherAccountTab)).toBeVisible();
});
