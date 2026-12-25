import { render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { useLeitores } from '../../../hooks/queries/useReaderQueries';
import { LeitoresPage } from '../../../pages/Readers';

vi.mock('../../../hooks/queries/useReaderQueries', () => ({
  useLeitores: vi.fn(),
  useLeitorPenaltySummary: () => ({ data: undefined }),
}));
vi.mock('../../../features/readers/ReaderModalNew', () => ({
  ReaderModalNew: () => null,
}));
vi.mock('../../../features/readers/ReaderModalDetails', () => ({
  ModalReaderDetails: () => null,
}));
vi.mock('../../../features/readers/ReaderFilter', () => ({
  ReaderFilter: () => null,
}));

const renderPage = (dataNascimento: string | null) => {
  vi.mocked(useLeitores).mockReturnValue({
    data: {
      content: [
        {
          matricula: '1',
          nomeCompleto: 'leitor',
          penalidade: null,
          cursoNome: 'Curso',
          readerCategory: 'Categoria',
          dataNascimento,
        },
      ],
      totalPages: 1,
      totalElements: 1,
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof useLeitores>);
  render(<LeitoresPage />);
};

describe('LeitoresPage', () => {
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

  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ['America/Sao_Paulo', '2000-05-20', '20/05/2000'],
    ['Asia/Tokyo', '2000-05-20', '20/05/2000'],
    ['America/Sao_Paulo', '2000-02-29', '29/02/2000'],
    ['America/Sao_Paulo', '2000-12-31', '31/12/2000'],
    ['America/Sao_Paulo', '2000-01-01', '01/01/2000'],
  ])('in %s, the birth date %s is shown as %s', (zone, birthDate, shown) => {
    vi.stubEnv('TZ', zone);
    renderPage(birthDate);
    expect(screen.getByText(shown)).toBeInTheDocument();
  });

  it('shows a dash when the reader has no birth date', () => {
    renderPage(null);
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});
