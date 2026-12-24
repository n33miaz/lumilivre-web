import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  useCompleteLoan,
  useCreateLoan,
  useDeleteLoan,
} from '../../../hooks/mutations/useLoanMutations';
import { DashboardPage } from '../../../pages/Dashboard';
import { buscarEmprestimosAtivosEAtrasados } from '../../../services/loanService';
import {
  exportDashboardPdf,
  exportDashboardXlsx,
} from '../../../utils/dashboardExport';

vi.mock('../../../contexts/ToastContext', () => ({
  useToast: () => ({ addToast: vi.fn() }),
}));
const lists = vi.hoisted(() => ({
  requests: [] as unknown[],
  months: undefined as unknown,
}));

vi.mock('../../../services/loanService');
vi.mock('../../../services/loanRequestService', () => ({
  buscarSolicitacoesPendentes: async () => lists.requests,
  processarSolicitacao: vi.fn(),
}));
vi.mock('../../../hooks/useDashboardQueries', async (importOriginal) => {
  const empty = { data: undefined, isLoading: false, error: null };
  return {
    ...(await importOriginal<object>()),
    useDashboardStats: () => ({ ...empty, data: { livros: 1, leitores: 1 } }),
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

const LoanActions = () => {
  const actions = {
    create: useCreateLoan(),
    return: useCompleteLoan(),
    delete: useDeleteLoan(),
  };
  return Object.entries(actions).map(([name, { mutate }]) => (
    <button key={name} onClick={() => mutate('1' as never)}>
      {`${name} loan`}
    </button>
  ));
};

const renderDashboard = () => {
  const client = new QueryClient();
  const page = () => (
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <DashboardPage />
        <LoanActions />
      </MemoryRouter>
    </QueryClientProvider>
  );
  const { rerender } = render(page());
  return { renderAgain: () => rerender(page()) };
};

const loan = (livroNome: string, dataDevolucao: string) => ({
  id: livroNome,
  livroNome,
  leitorNome: 'leitor',
  leitorMatricula: '1',
  tombo: 'T-1',
  dataEmprestimo: '2026-03-03',
  dataDevolucao,
  statusEmprestimo: 'ATIVO' as const,
});

const duePill = async (book: string, day: string) => {
  const row = (await screen.findByText(book)).closest('tr') as HTMLElement;
  return within(row).getByText(day);
};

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

  beforeEach(() => {
    vi.mocked(buscarEmprestimosAtivosEAtrasados)
      .mockReset()
      .mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    lists.requests = [];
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

  it.each([
    ['America/Sao_Paulo', '2026-03-10T22:00:00-03:00'],
    ['Asia/Tokyo', '2026-03-11T08:00:00+09:00'],
  ])('in %s at %s, a loan due on the library day is not late', async (zone, now) => {
    vi.stubEnv('TZ', zone);
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) });
    vi.mocked(buscarEmprestimosAtivosEAtrasados).mockResolvedValue([
      loan('Ontem', '2026-03-09'),
      loan('Hoje', '2026-03-10'),
      loan('Futuro', '2026-03-11'),
    ]);
    renderDashboard();

    expect(await duePill('Hoje', '10/03/2026')).toHaveClass('pill-warn');
    expect(await duePill('Ontem', '09/03/2026')).toHaveClass('pill-danger');
    expect(screen.queryByText('Futuro')).not.toBeInTheDocument();
  });

  it('moves the overdue table to the new library day while it is open', async () => {
    vi.stubEnv('TZ', 'Asia/Tokyo');
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2026-03-10T23:50:00-03:00'),
    });
    vi.mocked(buscarEmprestimosAtivosEAtrasados).mockResolvedValueOnce([
      loan('Dia dez', '2026-03-10'),
      loan('Dia onze', '2026-03-11'),
    ]);
    const { renderAgain } = renderDashboard();
    expect(await duePill('Dia dez', '10/03/2026')).toHaveClass('pill-warn');
    expect(screen.queryByText('Dia onze')).not.toBeInTheDocument();

    vi.mocked(buscarEmprestimosAtivosEAtrasados).mockReturnValue(
      new Promise(() => {}),
    );
    vi.setSystemTime(new Date('2026-03-11T00:05:00-03:00'));
    renderAgain();

    await waitFor(() =>
      expect(buscarEmprestimosAtivosEAtrasados).toHaveBeenCalledTimes(2),
    );
    expect(await duePill('Dia dez', '10/03/2026')).toHaveClass('pill-danger');
    expect(await duePill('Dia onze', '11/03/2026')).toHaveClass('pill-warn');
  });

  it.each(['create', 'return', 'delete'])(
    'refreshes the overdue table after the %s of a loan',
    async (action) => {
      vi.mocked(buscarEmprestimosAtivosEAtrasados)
        .mockResolvedValueOnce([loan('Antes', '2020-03-10')])
        .mockResolvedValue([loan('Depois', '2020-03-10')]);
      renderDashboard();
      expect(await screen.findByText('Antes')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: `${action} loan` }));

      expect(await screen.findByText('Depois')).toBeInTheDocument();
      expect(screen.queryByText('Antes')).not.toBeInTheDocument();
    },
  );
});
