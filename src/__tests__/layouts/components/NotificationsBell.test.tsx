import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

import { useAuth } from '../../../contexts/AuthContext';
import { NotificationsBell } from '../../../layouts/components/NotificationsBell';
import { getDashboardGerencialStats } from '../../../services/dashboardService';

vi.mock('../../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../../services/dashboardService', () => ({
  getDashboardGerencialStats: vi.fn().mockResolvedValue({}),
}));

const renderAs = (role: string) => {
  vi.mocked(useAuth).mockReturnValue({
    user: { id: '1', email: 'user@test.com', role, token: 'jwt-token' },
  } as ReturnType<typeof useAuth>);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <NotificationsBell />
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

describe('NotificationsBell', () => {
  beforeEach(() => vi.mocked(getDashboardGerencialStats).mockClear());

  it.each(['ADMIN', 'LIBRARIAN'])(
    'asks for the numbers as %s',
    async (role) => {
      renderAs(role);
      expect(
        screen.getByRole('button', { name: 'Notificações' }),
      ).toBeInTheDocument();
      await waitFor(() =>
        expect(getDashboardGerencialStats).toHaveBeenCalledTimes(1),
      );
    },
  );

  it('is hidden and asks for nothing as READER', () => {
    renderAs('READER');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(getDashboardGerencialStats).not.toHaveBeenCalled();
  });
});
