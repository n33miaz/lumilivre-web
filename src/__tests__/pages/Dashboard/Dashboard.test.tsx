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
vi.mock('../../../hooks/useDashboardQueries', () => {
  const empty = { data: undefined, isLoading: false, error: null };
  return {
    useDashboardStats: () => ({ ...empty, data: { livros: 1, leitores: 1 } }),
    useDashboardListas: () => ({ solicitacoes: empty, emprestimos: empty }),
    useDashboardAnalytics: () => ({
      statsGerenciais: empty,
      topLivros: empty,
      emprestimosPorMes: empty,
    }),
  };
});
vi.mock('../../../utils/dashboardExport', () => ({
  exportDashboardXlsx: vi.fn(),
  exportDashboardPdf: vi.fn(),
}));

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
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /exportar/i }));
    fireEvent.click(await screen.findByRole('button', { name: button }));

    await waitFor(() =>
      expect(write).toHaveBeenCalledWith(
        expect.anything(),
        `lumilivre-dashboard-2026-03-10.${ext}`,
      ),
    );
  });
});
