import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ModalLoanDetails } from '../../../features/loans/LoanModalDetails';

const updateLoan = vi.hoisted(() => vi.fn());

vi.mock('../../../services/bookService', () => ({
  buscarLivrosAgrupados: vi.fn().mockResolvedValue({ content: [] }),
}));
vi.mock('../../../hooks/mutations/useLoanMutations', () => {
  const mutation = () => ({ mutateAsync: vi.fn(), isPending: false });
  return {
    useUpdateLoan: () => ({ mutateAsync: updateLoan, isPending: false }),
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
  afterEach(() => {
    vi.unstubAllEnvs();
    updateLoan.mockClear();
  });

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

  it.each([
    ['2026-03-18T01:00:00Z', '2026-03-25T01:00:00Z'],
    ['2026-03-17T12:00:00-03:00', '2026-03-24T12:00:00-03:00'],
    ['2026-03-17', '2026-03-24'],
  ])('saves a loan from %s to %s with its local days', async (start, due) => {
    vi.stubEnv('TZ', 'America/Sao_Paulo');
    const client = new QueryClient();
    client.setQueryData(['livros-options'], [{ id: 7, nome: 'Livro' }]);
    render(
      <QueryClientProvider client={client}>
        <ModalLoanDetails
          isOpen
          onClose={vi.fn()}
          emprestimo={{
            id: '1',
            leitorMatricula: '1',
            livroIsbn: '-',
            livroNome: 'Livro',
            exemplarTombo: 'T-1',
            dataEmprestimo: start,
            dataDevolucao: due,
          }}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    fireEvent.click(await screen.findByRole('button', { name: /salvar/i }));

    await waitFor(() => expect(updateLoan).toHaveBeenCalledOnce());
    expect(updateLoan.mock.lastCall?.[0].payload).toMatchObject({
      data_emprestimo: '2026-03-17',
      data_devolucao: '2026-03-24',
    });
  });
});
