import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import i18n, { DEFAULT_LOCALE, SUPPORTED_LOCALES } from '../../i18n';
import { ConfiguracoesPage } from '../../pages/Settings';

const auth = vi.hoisted(() => ({ role: 'ADMIN' }));

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: '1', email: 'user@test.com', role: auth.role },
    logoutWithAnimation: vi.fn(),
  }),
}));
vi.mock('../../contexts/ToastContext', () => ({
  useToast: () => ({ addToast: vi.fn() }),
}));
vi.mock('../../contexts/LibraryConfigContext', () => ({
  useLibraryConfig: () => ({ libraryType: 'SCHOOL', isLoading: false }),
}));
vi.mock('../../components/ui/LocaleSwitcher', () => ({
  LocaleSwitcher: () => null,
}));
vi.mock('../../pages/Auth/components/ChangePasswordModal', () => ({
  ChangePasswordModal: () => null,
}));

const titleFor = (role: string) => {
  auth.role = role;
  const { unmount } = render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ConfiguracoesPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const title = screen.getByRole('heading', { level: 1 }).textContent;
  unmount();
  return title;
};

describe('Settings title', () => {
  afterEach(async () => {
    await i18n.changeLanguage(DEFAULT_LOCALE);
  });

  it.each([
    ['ADMIN', 'Olá, Administrador!'],
    ['LIBRARIAN', 'Olá, Bibliotecário!'],
    ['READER', 'Olá, Leitor!'],
  ])('greets %s with "%s"', (role, title) => {
    expect(titleFor(role)).toBe(title);
  });

  it.each(SUPPORTED_LOCALES)('greets each role apart in %s', async (locale) => {
    await i18n.changeLanguage(locale);

    const titles = ['ADMIN', 'LIBRARIAN', 'READER'].map(titleFor);

    expect(new Set(titles).size).toBe(3);
    expect(titles.join()).not.toContain('page.title');
  });
});
