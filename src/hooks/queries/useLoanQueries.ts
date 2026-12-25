import { useQuery, keepPreviousData } from '@tanstack/react-query';
import {
  buscarEmprestimosPaginado,
  buscarEmprestimosAvancado,
  buscarEmprestimosAtivosEAtrasados,
  buscarRanking,
  getEmprestimoStatusSummary,
  type EmprestimoFilterParams,
} from '../../services/loanService';
import { toLibraryDay } from '../../utils/formatters';

/**
 * Início da chave das consultas cuja resposta depende do dia da biblioteca:
 * depois da meia-noite, o próximo render já pergunta de novo. Começa com
 * 'emprestimos' de propósito: as mutações de empréstimo invalidam por esse
 * prefixo, então criar/devolver/excluir atualiza todas juntas.
 */
const loanDayKey = () => ['emprestimos', toLibraryDay(new Date())];

export function useEmprestimos(
  page: number,
  size: number,
  sort: string,
  termoBusca: string,
  filtrosAvancados: EmprestimoFilterParams,
) {
  return useQuery({
    queryKey: [
      ...loanDayKey(),
      'lista',
      page,
      size,
      sort,
      termoBusca,
      filtrosAvancados,
    ],
    queryFn: () => {
      const temFiltro = Object.values(filtrosAvancados).some((v) => !!v);
      if (temFiltro) {
        return buscarEmprestimosAvancado({
          ...filtrosAvancados,
          page,
          size,
          sort,
        });
      }
      return buscarEmprestimosPaginado(termoBusca, page, size, sort);
    },
    placeholderData: keepPreviousData,
    staleTime: 1000 * 60 * 1, // 1 minuto
  });
}

/** Contadores globais por status dos cartões-aba. */
export function useEmprestimoStatusSummary() {
  return useQuery({
    queryKey: [...loanDayKey(), 'status-summary'],
    queryFn: getEmprestimoStatusSummary,
    placeholderData: keepPreviousData,
    staleTime: 1000 * 60 * 1, // 1 minuto
  });
}

export function useEmprestimosAtivosEAtrasados() {
  return useQuery({
    queryKey: [...loanDayKey(), 'ativos-atrasados'],
    queryFn: buscarEmprestimosAtivosEAtrasados,
    placeholderData: keepPreviousData,
    staleTime: 1000 * 60 * 2, // 2 minutos
  });
}

export function useRanking(
  top: number,
  cursoId?: number,
  moduloId?: number,
  turnoId?: number,
) {
  return useQuery({
    queryKey: ['ranking', top, cursoId, moduloId, turnoId],
    queryFn: () => buscarRanking(top, cursoId, moduloId, turnoId),
    staleTime: 1000 * 60 * 10, // 10 minutos
    // gcTime longo: sem isto o cache é coletado em 5 min (default) e, ao sair e
    // voltar para a Classificação, tudo recarrega do zero (flash do loader).
    gcTime: 1000 * 60 * 30,
    placeholderData: keepPreviousData,
  });
}
