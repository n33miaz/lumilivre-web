import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { useEmprestimos } from '../../../hooks/queries/useLoanQueries';
import { EmprestimosPage } from '../../../pages/Loans';

vi.mock('../../../hooks/queries/useLoanQueries', () => ({
  useEmprestimos: vi.fn(),
  useEmprestimoStatusSummary: () => ({ data: undefined }),
}));
vi.mock('../../../features/loans/LoanModalDetails', () => ({
  ModalLoanDetails: () => null,
}));
vi.mock('../../../features/loans/LoanModalNew', () => ({
  LoanModalNew: () => null,
}));

const renderPage = (loan: { dataDevolucao: string; dataRetorno?: string }) => {
  vi.mocked(useEmprestimos).mockReturnValue({
    data: {
      content: [
        {
          id: '1',
          statusEmprestimo: loan.dataRetorno ? 'CONCLUIDO' : 'ATIVO',
          livroNome: 'Livro',
          livroTombo: 'T-1',
          nomeLeitor: 'leitor',
          matriculaLeitor: '1',
          curso: '',
          dataEmprestimo: '2026-03-03',
          dataRetorno: '',
          ...loan,
        },
      ],
      totalPages: 1,
      totalElements: 1,
    },
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof useEmprestimos>);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <EmprestimosPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return within(screen.getByText('T-1').closest('tr') as HTMLElement);
};

describe('EmprestimosPage', () => {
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
    ['America/Sao_Paulo', '2026-03-10T22:00:00-03:00', '2026-03-10'],
    ['Asia/Tokyo', '2026-03-10T22:00:00+09:00', '2026-03-10'],
    ['Asia/Tokyo', '2026-03-10T08:00:00+09:00', '2026-03-10'],
    ['America/Sao_Paulo', '2026-04-30T22:00:00-03:00', '2026-04-30'],
    ['America/Sao_Paulo', '2026-12-31T22:00:00-03:00', '2026-12-31'],
  ])('in %s at %s, "due today" asks for %s', (zone, now, today) => {
    vi.stubEnv('TZ', zone);
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) });
    renderPage({ dataDevolucao: today });

    fireEvent.click(screen.getByRole('button', { name: /^Vence hoje/ }));

    expect(vi.mocked(useEmprestimos).mock.lastCall?.[4]).toEqual({
      dataDevolucao: today,
      dataDevolucaoInicio: today,
    });
  });

  it.each([
    ['America/Sao_Paulo', '2026-03-10T22:00:00-03:00', '2026-03-10'],
    ['Asia/Tokyo', '2026-03-10T22:00:00+09:00', '2026-03-10'],
    ['Asia/Tokyo', '2026-03-10T22:00:00+09:00', '2026-03-10T12:00:00-03:00'],
  ])('in %s at %s, a loan due on %s is due today', (zone, now, dueAt) => {
    vi.stubEnv('TZ', zone);
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) });

    const row = renderPage({ dataDevolucao: dueAt });

    expect(row.getByText('Vence Hoje')).toBeInTheDocument();
    expect(row.getByText('10/03/2026')).toBeInTheDocument();
  });

  it.each([
    ['2026-03-10', false],
    ['2026-03-10T22:00:00-03:00', false],
    ['2026-03-11', true],
  ])('a return on %s of a loan due on 2026-03-10 is late: %s', (at, late) => {
    vi.stubEnv('TZ', 'America/Sao_Paulo');

    const row = renderPage({ dataDevolucao: '2026-03-10', dataRetorno: at });

    expect(row.queryByTitle('Devolvido após o prazo combinado') !== null).toBe(
      late,
    );
  });

  it.each([
    ['America/Sao_Paulo', '2026-03-11T01:00:00Z', '10/03/2026', false],
    ['Asia/Tokyo', '2026-03-10T16:00:00Z', '11/03/2026', true],
    ['America/Sao_Paulo', '2026-03-11', '11/03/2026', true],
    ['Asia/Tokyo', '2026-03-11', '11/03/2026', true],
  ])('in %s, a return on %s shows %s, late: %s', (zone, at, shown, late) => {
    vi.stubEnv('TZ', zone);

    const row = renderPage({ dataDevolucao: '2026-03-09', dataRetorno: at });
    expect(row.getByText(shown)).toBeInTheDocument();
    cleanup();

    const dueRow = renderPage({ dataDevolucao: '2026-03-10', dataRetorno: at });
    expect(
      dueRow.queryByTitle('Devolvido após o prazo combinado') !== null,
    ).toBe(late);
  });
});
