import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ModalLoanDetails } from '../../../features/loans/LoanModalDetails';

vi.mock('../../../services/bookService', () => ({
  buscarLivrosAgrupados: vi.fn().mockResolvedValue({ content: [] }),
}));
vi.mock('../../../hooks/mutations/useLoanMutations', () => {
  const mutation = () => ({ mutateAsync: vi.fn(), isPending: false });
  return {
    useUpdateLoan: mutation,
    useCompleteLoan: mutation,
    useDeleteLoan: mutation,
  };
});
vi.mock('../../../hooks/queries/useReaderQueries', () => ({
  useLeitoresOptions: () => ({ data: [] }),
}));
vi.mock('../../../hooks/queries/useBookQueries', () => ({
  useLivrosOptions: () => ({ data: [] }),
  useExemplares: () => ({ data: [], isLoading: false }),
}));

describe('ModalLoanDetails', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ['America/Sao_Paulo', '2026-03-03', '2026-03-10'],
    ['Asia/Tokyo', '2026-03-03', '2026-03-10'],
    [
      'America/Sao_Paulo',
      '2026-03-03T22:00:00-03:00',
      '2026-03-10T22:00:00-03:00',
    ],
  ])('in %s, keeps the days of a loan from %s to %s', (zone, start, due) => {
    vi.stubEnv('TZ', zone);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ModalLoanDetails
          isOpen
          onClose={vi.fn()}
          emprestimo={{
            id: '1',
            leitorMatricula: '1',
            livroIsbn: '-',
            exemplarTombo: 'T-1',
            dataEmprestimo: start,
            dataDevolucao: due,
          }}
        />
      </QueryClientProvider>,
    );

    const [borrowedAt, dueAt] = screen.getAllByPlaceholderText('dia/mês/ano');
    expect(borrowedAt).toHaveValue('03/03/2026');
    expect(dueAt).toHaveValue('10/03/2026');
  });
});
