import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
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

const renderQueries = () => {
  const client = new QueryClient();
  return renderHook(
    () => ({
      list: useEmprestimos(0, 10, 'status,asc', '', noFilters),
      counters: useEmprestimoStatusSummary(),
      active: useEmprestimosAtivosEAtrasados(),
      create: useCreateLoan(),
      complete: useCompleteLoan(),
      remove: useDeleteLoan(),
    }),
    {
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
      rerender();

      await waitFor(() => expect(requests[name]).toHaveBeenCalledTimes(2));
      expect(result.current[name].data).toBe('old');
      expect(result.current[name].isLoading).toBe(false);

      await act(async () => resolve('new' as never));
      await waitFor(() => expect(result.current[name].data).toBe('new'));
    },
  );

  // Neste fuso o dia do aparelho vira ao meio-dia da biblioteca.
  it('does not ask again when only the day of the device changes', async () => {
    vi.stubEnv('TZ', 'Asia/Tokyo');
    vi.setSystemTime(new Date('2026-03-10T23:50:00+09:00'));
    const { result, rerender } = renderQueries();
    await waitFor(() =>
      names.forEach((name) => expect(result.current[name].data).toBe('old')),
    );

    vi.setSystemTime(new Date('2026-03-11T00:05:00+09:00'));
    rerender();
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
