import { act, renderHook, waitFor } from '@testing-library/react';
import {
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  useCompleteLoan,
  useCreateLoan,
  useDeleteLoan,
} from '../../../hooks/mutations/useLoanMutations';
import {
  useEmprestimos,
  useEmprestimosAtivosEAtrasados,
  useEmprestimoStatusSummary,
} from '../../../hooks/queries/useLoanQueries';
import {
  buscarEmprestimosAtivosEAtrasados,
  buscarEmprestimosPaginado,
  getEmprestimoStatusSummary,
} from '../../../services/loanService';

vi.mock('../../../services/loanService');
vi.mock('../../../contexts/ToastContext', () => ({
  useToast: () => ({ addToast: vi.fn() }),
}));

const noFilters = {};
const requests = {
  list: vi.mocked(buscarEmprestimosPaginado),
  counters: vi.mocked(getEmprestimoStatusSummary),
  active: vi.mocked(buscarEmprestimosAtivosEAtrasados),
};
const names = ['list', 'counters', 'active'] as const;

const onError = vi.fn();

const renderQueries = () => {
  const client = new QueryClient({
    queryCache: new QueryCache({ onError }),
    defaultOptions: { queries: { retry: false } },
  });
  return renderHook(
    ({ page }) => ({
      list: useEmprestimos(page, 10, 'status,asc', '', noFilters),
      counters: useEmprestimoStatusSummary(),
      active: useEmprestimosAtivosEAtrasados(),
      create: useCreateLoan(),
      complete: useCompleteLoan(),
      remove: useDeleteLoan(),
    }),
    {
      initialProps: { page: 0 },
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
};

const answer = (value: string) =>
  names.forEach((name) => requests[name].mockResolvedValue(value as never));

describe('loan queries', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2026-03-10T23:50:00-03:00'),
    });
    answer('old');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it.each(names)(
    'asks for the %s again on a new library day and keeps the old answer',
    async (name) => {
      const { result, rerender } = renderQueries();
      await waitFor(() => expect(result.current[name].data).toBe('old'));

      let resolve: (value: never) => void = () => {};
      requests[name].mockReturnValue(
        new Promise<never>((done) => {
          resolve = done;
        }),
      );
      vi.setSystemTime(new Date('2026-03-11T00:05:00-03:00'));
      rerender({ page: 0 });

      await waitFor(() => expect(requests[name]).toHaveBeenCalledTimes(2));
      expect(result.current[name].data).toBe('old');
      expect(result.current[name].isLoading).toBe(false);

      await act(async () => resolve('new' as never));
      await waitFor(() => expect(result.current[name].data).toBe('new'));
    },
  );

  it.each(names)(
    'keeps the last good %s when the request of a new day fails',
    async (name) => {
      const { result, rerender } = renderQueries();
      await waitFor(() => expect(result.current[name].data).toBe('old'));

      requests[name].mockRejectedValue(new Error('refused'));
      vi.setSystemTime(new Date('2026-03-11T00:05:00-03:00'));
      rerender({ page: 0 });

      await waitFor(() => expect(result.current[name].isError).toBe(true));
      expect(result.current[name].data).toBe('old');
      // As telas trocam o conteúdo pela mensagem quando há `error`.
      expect(result.current[name].error).toBeNull();
      expect(onError).toHaveBeenCalledTimes(1);

      // Outro dia sem resposta: os dados continuam lá.
      vi.setSystemTime(new Date('2026-03-12T00:05:00-03:00'));
      rerender({ page: 0 });
      await waitFor(() => expect(onError).toHaveBeenCalledTimes(2));
      expect(result.current[name].data).toBe('old');

      requests[name].mockResolvedValue('new' as never);
      await act(async () => {
        await result.current[name].refetch();
      });
      await waitFor(() => expect(result.current[name].data).toBe('new'));
      expect(result.current[name].isError).toBe(false);
    },
  );

  it.each(names)('reports the error of the %s without data', async (name) => {
    const refused = new Error('refused');
    requests[name].mockRejectedValue(refused);
    const { result } = renderQueries();

    await waitFor(() => expect(result.current[name].isError).toBe(true));
    expect(result.current[name].data).toBeUndefined();
    expect(result.current[name].error).toBe(refused);
  });

  it('does not show the rows of another page when a page fails', async () => {
    const { result, rerender } = renderQueries();
    await waitFor(() => expect(result.current.list.data).toBe('old'));

    const refused = new Error('refused');
    requests.list.mockRejectedValue(refused);
    rerender({ page: 1 });

    await waitFor(() => expect(result.current.list.error).toBe(refused));
    expect(result.current.list.data).toBeUndefined();
  });

  // Neste fuso o dia do aparelho vira ao meio-dia da biblioteca.
  it('does not ask again when only the day of the device changes', async () => {
    vi.stubEnv('TZ', 'Asia/Tokyo');
    vi.setSystemTime(new Date('2026-03-10T23:50:00+09:00'));
    const { result, rerender } = renderQueries();
    await waitFor(() =>
      names.forEach((name) => expect(result.current[name].data).toBe('old')),
    );

    vi.setSystemTime(new Date('2026-03-11T00:05:00+09:00'));
    rerender({ page: 0 });
    await act(async () => {});

    names.forEach((name) =>
      expect(requests[name]).toHaveBeenCalledTimes(1),
    );
  });

  it.each(['create', 'complete', 'remove'] as const)(
    'after %s, refreshes the list, the counters and the active loans',
    async (mutation) => {
      const { result } = renderQueries();
      await waitFor(() =>
        names.forEach((name) => expect(result.current[name].data).toBe('old')),
      );

      answer('new');
      await act(async () => {
        await result.current[mutation].mutateAsync('1' as never);
      });

      await waitFor(() =>
        names.forEach((name) => expect(result.current[name].data).toBe('new')),
      );
    },
  );
});
