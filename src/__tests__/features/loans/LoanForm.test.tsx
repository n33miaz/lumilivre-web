import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LoanForm } from '../../../features/loans/LoanForm';

vi.mock('../../../hooks/queries/useReaderQueries', () => ({
  useLeitoresOptions: () => ({ data: [] }),
}));
vi.mock('../../../hooks/queries/useBookQueries', () => ({
  useLivrosOptions: () => ({ data: [] }),
  useExemplares: () => ({ data: [], isLoading: false }),
}));

describe('LoanForm', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it.each([
    [
      'America/Sao_Paulo',
      '2026-03-10T22:00:00-03:00',
      '10/03/2026',
      '17/03/2026',
    ],
    ['Asia/Tokyo', '2026-03-10T22:00:00+09:00', '10/03/2026', '17/03/2026'],
    ['Asia/Tokyo', '2026-03-11T08:00:00+09:00', '10/03/2026', '17/03/2026'],
    ['Europe/Lisbon', '2026-03-11T01:00:00Z', '10/03/2026', '17/03/2026'],
    [
      'Pacific/Kiritimati',
      '2026-03-11T08:00:00+14:00',
      '10/03/2026',
      '17/03/2026',
    ],
    [
      'America/Sao_Paulo',
      '2026-04-30T22:00:00-03:00',
      '30/04/2026',
      '07/05/2026',
    ],
    [
      'America/Sao_Paulo',
      '2026-12-31T22:00:00-03:00',
      '31/12/2026',
      '07/01/2027',
    ],
    ['Asia/Tokyo', '2027-01-01T08:00:00+09:00', '31/12/2026', '07/01/2027'],
  ])('in %s, a new loan at %s starts on %s', (zone, now, start, due) => {
    vi.stubEnv('TZ', zone);
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) });

    render(<LoanForm formId="loan" onSubmit={vi.fn()} />);

    const [borrowedAt, dueAt] = screen.getAllByPlaceholderText('dia/mês/ano');
    expect(borrowedAt).toHaveValue(start);
    expect(dueAt).toHaveValue(due);
  });
});
