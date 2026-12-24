import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ModalLoanDetails } from '../../../features/loans/LoanModalDetails';
import api from '../../../services/api';
import { atualizarEmprestimo } from '../../../services/loanService';

const updateLoan = vi.hoisted(() => vi.fn());

vi.mock('../../../services/api', () => ({ default: { put: vi.fn() } }));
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

const ZONES = [
  'America/Sao_Paulo',
  'Europe/Lisbon',
  'Asia/Tokyo',
  'Pacific/Kiritimati',
];

const renderLoan = (dataEmprestimo: string, dataDevolucao: string) => {
  const client = new QueryClient();
  client.setQueryData(['livros-options'], [{ id: 7, nome: 'Livro' }]);
  return render(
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
          dataEmprestimo,
          dataDevolucao,
        }}
      />
    </QueryClientProvider>,
  );
};

describe('ModalLoanDetails', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    updateLoan.mockReset();
    vi.mocked(api.put).mockReset();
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
    renderLoan(start, due);

    const [borrowedAt, dueAt] = screen.getAllByPlaceholderText('dia/mês/ano');
    expect(borrowedAt).toHaveValue('03/03/2026');
    expect(dueAt).toHaveValue('10/03/2026');
  });

  it.each([
    ['2026-03-18T01:00:00Z', '2026-03-25T01:00:00Z'],
    ['2026-03-17T12:00:00-03:00', '2026-03-24T12:00:00-03:00'],
    ['2026-03-17', '2026-03-24'],
  ])('saves a loan from %s to %s with its library days', async (start, due) => {
    vi.stubEnv('TZ', 'America/Sao_Paulo');
    renderLoan(start, due);

    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    fireEvent.click(await screen.findByRole('button', { name: /salvar/i }));

    await waitFor(() => expect(updateLoan).toHaveBeenCalledOnce());
    expect(updateLoan.mock.lastCall?.[0].payload).toMatchObject({
      data_emprestimo: '2026-03-17',
      data_devolucao: '2026-03-24',
    });
  });

  it.each(ZONES)(
    'in %s, shows a loan due at night on its library day',
    (zone) => {
      vi.stubEnv('TZ', zone);
      renderLoan('2026-03-18T01:00:00Z', '2026-03-25T01:00:00Z');

      const [borrowedAt, dueAt] = screen.getAllByPlaceholderText('dia/mês/ano');
      expect(borrowedAt).toHaveValue('17/03/2026');
      expect(dueAt).toHaveValue('24/03/2026');
    },
  );

  it.each(ZONES)(
    'in %s, three saves without a change keep the dates',
    async (zone) => {
      vi.stubEnv('TZ', zone);
      updateLoan.mockImplementation(({ id, payload }) =>
        atualizarEmprestimo(id, payload),
      );
      vi.mocked(api.put).mockResolvedValue({ data: {} });
      const saved = {
        borrowedAt: '2026-03-17T12:00:00-03:00',
        dueAt: '2026-03-24T12:00:00-03:00',
      };

      let loan = saved;
      for (let save = 1; save <= 3; save += 1) {
        const { unmount } = renderLoan(loan.borrowedAt, loan.dueAt);
        fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
        fireEvent.click(await screen.findByRole('button', { name: /salvar/i }));
        await waitFor(() => expect(api.put).toHaveBeenCalledTimes(save));
        loan = vi.mocked(api.put).mock.lastCall?.[1] as typeof saved;
        expect(loan).toMatchObject(saved);
        unmount();
      }
    },
  );
});
