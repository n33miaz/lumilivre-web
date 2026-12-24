import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

import App from '../App';
import { AuthProvider } from '../contexts/AuthContext';
import { ToastProvider } from '../contexts/ToastContext';

vi.mock('../layouts/MainLayout', () => ({
  MainLayout: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('../pages/Landing', () => ({ LandingPage: () => <p>landing</p> }));
vi.mock('../pages/Auth/Login', () => ({ LoginPage: () => <p>login</p> }));
vi.mock('../pages/Dashboard', () => ({
  DashboardPage: () => <p>dashboard</p>,
}));
vi.mock('../pages/Books', () => ({ LivrosPage: () => <p>books</p> }));
vi.mock('../pages/Readers', () => ({ LeitoresPage: () => <p>readers</p> }));
vi.mock('../pages/Loans', () => ({ EmprestimosPage: () => <p>loans</p> }));
vi.mock('../pages/Conteudos', () => ({ ConteudosPage: () => <p>contents</p> }));
vi.mock('../pages/Ranking', () => ({
  ClassificacaoPage: () => <p>ranking</p>,
}));
vi.mock('../pages/Reports', () => ({ RelatoriosPage: () => <p>reports</p> }));
vi.mock('../pages/Settings', () => ({
  ConfiguracoesPage: () => <p>settings</p>,
}));

const STAFF_ROUTES = [
  'dashboard',
  'books',
  'readers',
  'loans',
  'contents',
  'reports',
];
const SHARED_ROUTES = ['ranking', 'settings'];

const openAs = (role: string, route: string) => {
  localStorage.setItem(
    'user',
    JSON.stringify({ id: '1', email: 'user@test.com', role }),
  );
  sessionStorage.setItem('authToken', 'jwt-token');
  render(
    <MemoryRouter initialEntries={[`/admin/${route}`]}>
      <ToastProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
};

describe('App routes by role', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  describe.each(['ADMIN', 'LIBRARIAN', 'BIBLIOTECARIO'])('%s', (role) => {
    it.each([...STAFF_ROUTES, ...SHARED_ROUTES])('opens %s', async (route) => {
      openAs(role, route);
      expect(await screen.findByText(route)).toBeInTheDocument();
    });
  });

  describe.each(['READER', 'LEITOR'])('%s', (role) => {
    it.each(SHARED_ROUTES)('opens %s', async (route) => {
      openAs(role, route);
      expect(await screen.findByText(route)).toBeInTheDocument();
    });

    it.each(STAFF_ROUTES)('is sent from %s to the ranking', async (route) => {
      openAs(role, route);
      expect(await screen.findByText('ranking')).toBeInTheDocument();
      expect(screen.queryByText(route)).not.toBeInTheDocument();
    });
  });
});
