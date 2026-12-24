import { useEffect } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Link, MemoryRouter, useLocation } from 'react-router-dom';

import App from '../../App';
import { AuthProvider } from '../../contexts/AuthContext';
import { ToastProvider } from '../../contexts/ToastContext';

const onMount = vi.hoisted(() => vi.fn<(page: string) => void>());

function StubPage({ name }: { name: string }) {
  const { search } = useLocation();
  useEffect(() => onMount(name), [name]);
  return <h1>{`${name}${search}`}</h1>;
}

vi.mock('../../layouts/components/NotificationsBell', () => ({
  NotificationsBell: () => null,
}));
vi.mock('../../pages/Landing', () => ({ LandingPage: () => null }));
vi.mock('../../pages/Auth/Login', () => ({ LoginPage: () => null }));
vi.mock('../../pages/Download', () => ({ DownloadAppPage: () => null }));
vi.mock('../../pages/Books', () => ({
  LivrosPage: () => <StubPage name="books" />,
}));
vi.mock('../../pages/Readers', () => ({
  LeitoresPage: () => <StubPage name="readers" />,
}));
vi.mock('../../pages/Ranking', () => ({
  ClassificacaoPage: () => <StubPage name="ranking" />,
}));
vi.mock('../../pages/Settings', () => ({
  ConfiguracoesPage: () => <StubPage name="settings" />,
}));

const mountsOf = (page: string) =>
  onMount.mock.calls.filter(([name]) => name === page).length;

const heading = (name: string) => screen.queryAllByRole('heading', { name });

function CurrentPath() {
  return <output>{useLocation().pathname}</output>;
}

const currentPath = () => screen.getByRole('status').textContent;

const openAs = (role: string, path: string) => {
  localStorage.setItem(
    'user',
    JSON.stringify({ id: '1', email: 'user@test.com', role }),
  );
  sessionStorage.setItem('authToken', 'jwt-token');
  render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ToastProvider>
      <Link to="/admin/books">go to books</Link>
      <Link to="/admin/books?page=2">go to page 2</Link>
      <Link to="/admin/readers">go to readers</Link>
      <Link to="/admin/settings">go to settings</Link>
      <CurrentPath />
    </MemoryRouter>,
  );
};

const follow = (name: string) =>
  fireEvent.click(screen.getByRole('link', { name }));

const waitUntilGone = (name: string) =>
  waitFor(() => expect(heading(name)).toHaveLength(0), { timeout: 3000 });

/** Opens `first` with `second` already loaded, so the next change is immediate. */
const openLoaded = async (role: string, first: string, second: string) => {
  openAs(role, `/admin/${second}`);
  await screen.findByRole('heading', { name: second });
  follow(`go to ${first}`);
  await screen.findByRole('heading', { name: first });
  await waitUntilGone(second);
  onMount.mockClear();
};

describe('MainLayout page transition', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    onMount.mockClear();
  });

  it('keeps the old page in the leaving copy and mounts the new one once', async () => {
    await openLoaded('ADMIN', 'books', 'readers');

    follow('go to readers');

    expect(mountsOf('readers')).toBe(1);
    expect(heading('readers')).toHaveLength(1);
    expect(heading('books')).toHaveLength(1);

    await waitUntilGone('books');
    expect(mountsOf('readers')).toBe(1);
    expect(mountsOf('books')).toBe(0);
  });

  it('does not remount the page when only the query string changes', async () => {
    openAs('ADMIN', '/admin/books');
    await screen.findByRole('heading', { name: 'books' });

    follow('go to page 2');

    await screen.findByRole('heading', { name: 'books?page=2' });
    expect(screen.getAllByRole('heading', { name: /books/ })).toHaveLength(1);
    expect(mountsOf('books')).toBe(1);
  });

  it('does not repeat a redirect from the leaving copy', async () => {
    await openLoaded('LEITOR', 'settings', 'ranking');

    follow('go to books');
    expect(currentPath()).toBe('/admin/ranking');
    follow('go to settings');

    expect(currentPath()).toBe('/admin/settings');
    await waitUntilGone('ranking');
    expect(currentPath()).toBe('/admin/settings');
  });
});
