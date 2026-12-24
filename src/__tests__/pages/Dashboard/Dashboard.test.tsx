import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { DashboardPage } from '../../../pages/Dashboard';
import {
  exportDashboardPdf,
  exportDashboardXlsx,
} from '../../../utils/dashboardExport';

vi.mock('../../../contexts/ToastContext', () => ({
  useToast: () => ({ addToast: vi.fn() }),
}));
const lists = vi.hoisted(() => ({
  requests: undefined as unknown,
  months: undefined as unknown,
}));

vi.mock('../../../hooks/useDashboardQueries', () => {
  const empty = { data: undefined, isLoading: false, error: null };
  return {
    useDashboardStats: () => ({ ...empty, data: { livros: 1, leitores: 1 } }),
    useDashboardListas: () => ({
      solicitacoes: { ...empty, data: lists.requests },
      emprestimos: empty,
    }),
    useDashboardAnalytics: () => ({
      statsGerenciais: empty,
      topLivros: empty,
      emprestimosPorMes: { ...empty, data: lists.months },
    }),
  };
});
vi.mock('../../../utils/dashboardExport', () => ({
  exportDashboardXlsx: vi.fn(),
  exportDashboardPdf: vi.fn(),
}));

const renderDashboard = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe('DashboardPage', () => {
  beforeAll(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    lists.requests = undefined;
    lists.months = undefined;
  });

  it.each([
    ['xlsx', /excel/i, exportDashboardXlsx],
    ['pdf', /pdf/i, exportDashboardPdf],
  ])('names the %s export with the local day', async (ext, button, write) => {
    vi.stubEnv('TZ', 'America/Sao_Paulo');
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2026-03-10T22:00:00-03:00'),
    });
    renderDashboard();

    fireEvent.click(screen.getByRole('button', { name: /exportar/i }));
    fireEvent.click(await screen.findByRole('button', { name: button }));

    await waitFor(() =>
      expect(write).toHaveBeenCalledWith(
        expect.anything(),
        `lumilivre-dashboard-2026-03-10.${ext}`,
      ),
    );
  });

  it.each(['America/Sao_Paulo', 'Asia/Tokyo'])(
    'in %s, shows a request on its library day',
    async (zone) => {
      vi.stubEnv('TZ', zone);
      lists.requests = [
        {
          id: '1',
          leitorNome: 'leitor',
          livroNome: 'Livro',
          dataSolicitacao: '2026-03-25T01:00:00Z',
        },
      ];
      renderDashboard();

      expect(await screen.findByText('24/03/2026')).toBeInTheDocument();
    },
  );

  it.each([
    ['America/Sao_Paulo', '2026-12-31T22:00:00-03:00'],
    ['Asia/Tokyo', '2027-01-01T08:00:00+09:00'],
  ])('in %s at %s, "this year" is the library year', async (zone, now) => {
    vi.stubEnv('TZ', zone);
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) });
    lists.months = [{ mes: '2026-05-01', total: 137 }];
    renderDashboard();
    expect(await screen.findByText('137')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /período/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Este ano' }));

    expect(screen.getByText('137')).toBeInTheDocument();
  });
});
