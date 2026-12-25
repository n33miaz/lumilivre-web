import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { ToastProvider } from '../../../contexts/ToastContext';
import { ConteudosPage } from '../../../pages/Conteudos';
import { EmprestimosPage } from '../../../pages/Loans';
import { LeitoresPage } from '../../../pages/Readers';

const query = vi.hoisted(() => ({ current: {} }));

vi.mock('../../../hooks/queries/useLoanQueries', async (original) => ({
  ...(await original<object>()),
  useEmprestimos: () => query.current,
  useEmprestimoStatusSummary: () => ({}),
}));
vi.mock('../../../hooks/queries/useReaderQueries', async (original) => ({
  ...(await original<object>()),
  useLeitores: () => query.current,
  useLeitorPenaltySummary: () => ({}),
}));
vi.mock('../../../hooks/queries/useContentQueries', async (original) => ({
  ...(await original<object>()),
  useConteudos: () => query.current,
}));
vi.mock('../../../services/api', () => ({
  default: { get: () => new Promise(() => {}) },
}));

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>
    <ToastProvider>
      <MemoryRouter>{children}</MemoryRouter>
    </ToastProvider>
  </QueryClientProvider>
);

const enumOf = (code: string) => ({ code, label: code });
const loan = {
  id: '1',
  statusEmprestimo: 'CONCLUIDO',
  livroNome: 'Item',
  dataEmprestimo: '2026-03-03',
  dataDevolucao: '2026-03-10',
};
const reader = { matricula: '1', nomeCompleto: 'Item', penalidade: null };
const content = {
  id: '1',
  title: 'Item',
  contentType: enumOf('WORK'),
  status: enumOf('PUBLISHED'),
  audienceScope: enumOf('ALL'),
};
const page = (...items: object[]) => ({ content: items });
const count = (selector: string) => document.querySelectorAll(selector).length;

describe.each([
  [
    'loans',
    EmprestimosPage,
    page(),
    page(loan),
    8,
    'Não foi possível carregar os empréstimos.',
  ],
  [
    'readers',
    LeitoresPage,
    page(),
    page(reader),
    6,
    'Não foi possível carregar os dados dos leitores.',
  ],
  ['contents', ConteudosPage, [], [content], 0, 'Erro ao carregar conteúdos'],
])('%s list', (_, Page, empty, one, columns, errorText) => {
  beforeAll(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
  });

  const show = (state: object) => {
    query.current = { isLoading: false, isError: false, error: null, ...state };
    render(<Page />, { wrapper });
    expect(count('#filter-toggle-button')).toBe(1);
    expect(count('th')).toBe(columns);
  };
  const expectMessage = (text: string) => {
    const cell = screen.getByText(text).closest('td');
    expect(cell?.colSpan ?? 0).toBe(columns);
    expect(screen.queryByText('DETALHES')).not.toBeInTheDocument();
  };

  it('shows that it is loading', () => {
    show({ isLoading: true });
    if (columns) expectMessage('…');
    else expect(count('.animate-pulse')).toBe(6);
  });

  it('shows the error', () => {
    show({ isError: true, error: new Error('down') });
    expectMessage(errorText);
  });

  it('shows that it is empty', () => {
    show({ data: empty });
    expectMessage('Nenhum resultado encontrado.');
  });

  it('shows one row', () => {
    show({ data: one });
    expect(screen.getByText('Item')).toBeInTheDocument();
    expect(screen.getAllByText('DETALHES')).toHaveLength(1);
  });
});
