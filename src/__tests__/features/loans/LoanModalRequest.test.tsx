import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LoanModalRequest } from '../../../features/loans/LoanModalRequest';

vi.mock('../../../contexts/ToastContext', () => ({
  useToast: () => ({ addToast: vi.fn() }),
}));
vi.mock('../../../hooks/mutations/useLoanMutations', () => ({
  useProcessLoanRequest: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('../../../services/bookService', () => ({
  buscarLivrosAgrupados: vi.fn().mockResolvedValue({ content: [] }),
}));

describe('LoanModalRequest', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each(['America/Sao_Paulo', 'Asia/Tokyo'])(
    'in %s, shows the library day and time of the request',
    (zone) => {
      vi.stubEnv('TZ', zone);
      render(
        <QueryClientProvider client={new QueryClient()}>
          <LoanModalRequest
            isOpen
            onClose={vi.fn()}
            solicitacao={{
              id: '1',
              leitorNome: 'leitor',
              livroNome: 'Livro',
              dataSolicitacao: '2026-03-25T01:00:00Z',
            }}
          />
        </QueryClientProvider>,
      );

      expect(screen.getByDisplayValue(/^24\/03\/2026,? 22:00$/)).toBeVisible();
    },
  );
});
