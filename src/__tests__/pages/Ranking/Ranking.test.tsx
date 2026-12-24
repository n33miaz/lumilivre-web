import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuth } from '../../../contexts/AuthContext';
import { ClassificacaoPage } from '../../../pages/Ranking';
import { buscarEstatisticasGrafico } from '../../../services/courseService';

vi.mock('../../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../../services/courseService', () => ({
  buscarCursos: vi.fn().mockResolvedValue({ content: [] }),
  buscarEstatisticasGrafico: vi.fn().mockResolvedValue([]),
}));
vi.mock('../../../services/academicModuleService', () => ({
  buscarModulos: vi.fn().mockResolvedValue([]),
}));
vi.mock('../../../services/studyShiftService', () => ({
  buscarTurnos: vi.fn().mockResolvedValue([]),
}));
vi.mock('../../../services/loanService', () => ({
  buscarRanking: vi.fn().mockResolvedValue([]),
}));

const renderAs = (role: string) => {
  vi.mocked(useAuth).mockReturnValue({
    user: { id: '1', email: 'user@test.com', role, token: 'jwt-token' },
  } as ReturnType<typeof useAuth>);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ClassificacaoPage />
    </QueryClientProvider>,
  );
};

describe('ClassificacaoPage', () => {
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

  beforeEach(() => vi.mocked(buscarEstatisticasGrafico).mockClear());

  it.each(['ADMIN', 'LIBRARIAN'])(
    'shows the statistics to %s',
    async (role) => {
      renderAs(role);
      expect(
        await screen.findByText('Distribuição de Empréstimos'),
      ).toBeInTheDocument();
      await waitFor(() =>
        expect(buscarEstatisticasGrafico).toHaveBeenCalledTimes(3),
      );
    },
  );

  it('shows the ranking without the statistics to READER', async () => {
    renderAs('READER');
    expect(await screen.findByText('Pódio dos Maiores')).toBeInTheDocument();
    expect(
      screen.queryByText('Distribuição de Empréstimos'),
    ).not.toBeInTheDocument();
    expect(buscarEstatisticasGrafico).not.toHaveBeenCalled();
  });
});
