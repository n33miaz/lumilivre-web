import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { useEmprestimos } from '../../../hooks/queries/useLoanQueries';
import { ModalLoanDetails } from '../../../features/loans/LoanModalDetails';
import { EmprestimosPage } from '../../../pages/Loans';
import { getEmprestimoStatusSummary } from '../../../services/loanService';

vi.mock('../../../hooks/queries/useLoanQueries', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useEmprestimos: vi.fn(),
}));
vi.mock('../../../services/loanService', () => ({
  getEmprestimoStatusSummary: vi.fn(),
}));
vi.mock('../../../features/loans/LoanModalDetails', () => ({
  ModalLoanDetails: vi.fn(() => null),
}));
vi.mock('../../../features/loans/LoanModalNew', () => ({
  LoanModalNew: () => null,
}));

const summary = (dueToday: number) => ({
  all: 90,
  active: 80,
  overdue: 70,
  dueToday,
  completed: 60,
});

const renderPage = (loan: {
  dataDevolucao: string;
  dataEmprestimo?: string;
  dataRetorno?: string;
}) => {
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

  beforeEach(() => {
    vi.mocked(getEmprestimoStatusSummary)
      .mockReset()
      .mockResolvedValue(summary(5));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it.each([
    ['America/Sao_Paulo', '2026-03-10T22:00:00-03:00', '2026-03-10'],
    ['Asia/Tokyo', '2026-03-10T22:00:00+09:00', '2026-03-10'],
    ['Asia/Tokyo', '2026-03-11T08:00:00+09:00', '2026-03-10'],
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
    [
      'America/Sao_Paulo',
      '2026-03-10T22:00:00-03:00',
      '2026-03-10T12:00:00-03:00',
    ],
    ['America/Sao_Paulo', '2026-03-10T09:00:00-03:00', '2026-03-11T01:00:00Z'],
    ['Asia/Tokyo', '2026-03-11T08:00:00+09:00', '2026-03-11T01:00:00Z'],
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
    ['Asia/Tokyo', '2026-03-10T16:00:00Z', '10/03/2026', false],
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

  it.each([
    ['2026-03-25T01:00:00Z', '2026-03-25T13:00:00Z', true],
    ['2026-03-25T01:00:00Z', '2026-03-25T02:00:00Z', false],
    ['2026-03-25T12:00:00-03:00', '2026-03-25T13:00:00Z', false],
  ])('a loan due at %s and returned at %s is late: %s', (due, at, late) => {
    vi.stubEnv('TZ', 'America/Sao_Paulo');

    const row = renderPage({ dataDevolucao: due, dataRetorno: at });

    expect(row.queryByTitle('Devolvido após o prazo combinado') !== null).toBe(
      late,
    );
  });

  it.each([
    ['2026-03-18T01:00:00Z', '2026-03-25T01:00:00Z', '17', '24'],
    ['2026-03-17T12:00:00-03:00', '2026-03-24T12:00:00-03:00', '17', '24'],
    ['2026-03-17', '2026-03-24', '17', '24'],
  ])(
    'a loan from %s to %s is shown and opened with days %s and %s',
    (start, due, startDay, dueDay) => {
      vi.stubEnv('TZ', 'America/Sao_Paulo');
      const row = renderPage({ dataEmprestimo: start, dataDevolucao: due });

      expect(row.getByText(`${startDay}/03/2026`)).toBeInTheDocument();
      expect(row.getByText(`${dueDay}/03/2026`)).toBeInTheDocument();

      fireEvent.click(row.getByRole('button', { name: 'DETALHES' }));

      expect(
        vi.mocked(ModalLoanDetails).mock.lastCall?.[0].emprestimo,
      ).toMatchObject({
        dataEmprestimo: `2026-03-${startDay}`,
        dataDevolucao: `2026-03-${dueDay}`,
      });
    },
  );

  it.each([
    'America/Sao_Paulo',
    'Europe/Lisbon',
    'Asia/Tokyo',
    'Pacific/Kiritimati',
  ])('in %s, a loan due at night is due on the library day', (zone) => {
    vi.stubEnv('TZ', zone);
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2026-03-25T01:30:00Z'),
    });

    const row = renderPage({ dataDevolucao: '2026-03-25T01:00:00Z' });
    expect(row.getByText('24/03/2026')).toBeInTheDocument();
    expect(row.getByText('Vence Hoje')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Vence hoje/ }));
    expect(vi.mocked(useEmprestimos).mock.lastCall?.[4]).toEqual({
      dataDevolucao: '2026-03-24',
      dataDevolucaoInicio: '2026-03-24',
    });
  });

  it('moves "due today" to the new day on the first render after midnight', () => {
    vi.stubEnv('TZ', 'America/Sao_Paulo');
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2026-03-10T23:50:00-03:00'),
    });
    const row = renderPage({ dataDevolucao: '2026-03-10' });
    fireEvent.click(screen.getByRole('button', { name: /^Vence hoje/ }));
    expect(row.getByText('Vence Hoje')).toBeInTheDocument();

    vi.setSystemTime(new Date('2026-03-11T00:05:00-03:00'));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a' } });

    expect(vi.mocked(useEmprestimos).mock.lastCall?.[4]).toEqual({
      dataDevolucao: '2026-03-11',
      dataDevolucaoInicio: '2026-03-11',
    });
    expect(row.getByText('Atrasado')).toBeInTheDocument();
  });

  it('asks for the counters again on the first render after midnight', async () => {
    vi.stubEnv('TZ', 'America/Sao_Paulo');
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2026-03-10T23:40:00-03:00'),
    });
    renderPage({ dataDevolucao: '2026-03-10' });
    const dueToday = screen.getByRole('button', { name: /^Vence hoje/ });
    const search = screen.getByRole('textbox');
    await waitFor(() => expect(dueToday).toHaveTextContent('5'));

    vi.setSystemTime(new Date('2026-03-10T23:50:00-03:00'));
    fireEvent.change(search, { target: { value: 'a' } });
    expect(getEmprestimoStatusSummary).toHaveBeenCalledTimes(1);

    let answer: (value: ReturnType<typeof summary>) => void = () => {};
    vi.mocked(getEmprestimoStatusSummary).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    vi.setSystemTime(new Date('2026-03-11T00:05:00-03:00'));
    fireEvent.change(search, { target: { value: 'ab' } });
    await waitFor(() =>
      expect(getEmprestimoStatusSummary).toHaveBeenCalledTimes(2),
    );
    expect(dueToday).toHaveTextContent('5');

    answer(summary(3));
    await waitFor(() => expect(dueToday).toHaveTextContent('3'));
  });
});
