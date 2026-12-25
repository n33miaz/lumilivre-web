import {
  hashKey,
  keepPreviousData,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query';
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
 * Consulta cuja resposta depende do dia da biblioteca, que por isso faz parte
 * da chave: depois da meia-noite, o próximo render já pergunta de novo. A chave
 * começa com 'emprestimos' de propósito: as mutações de empréstimo invalidam
 * por esse prefixo, então criar/devolver/excluir atualiza todas juntas.
 *
 * O novo dia parte da última resposta boa da mesma consulta. Se o pedido
 * falhar, ela continua em `data` e `isError` fica verdadeiro; o aviso sai pelo
 * `onError` do cache. `error` só vem preenchido quando não há dados: as telas
 * trocam o conteúdo pela mensagem quando ele existe.
 */
function useLoanDayQuery<T>(
  key: QueryKey,
  queryFn: () => Promise<T>,
  staleTime: number,
) {
  const queryClient = useQueryClient();

  const lastGoodData = () => {
    const hash = hashKey(key);
    return queryClient
      .getQueriesData<T>({ queryKey: ['emprestimos'] })
      .filter(
        ([[, , ...rest], data]) => data !== undefined && hashKey(rest) === hash,
      )
      .sort(([a], [b]) => String(b[1]).localeCompare(String(a[1])))[0]?.[1];
  };

  const query = useQuery({
    queryKey: ['emprestimos', toLibraryDay(new Date()), ...key],
    queryFn,
    initialData: lastGoodData,
    // Vencida desde sempre, para o novo dia ser pedido de imediato. Não pode
    // ser 0, que a biblioteca lê como "nunca houve dados".
    initialDataUpdatedAt: 1,
    placeholderData: keepPreviousData,
    staleTime,
  });

  return { ...query, error: query.data === undefined ? query.error : null };
}

export function useEmprestimos(
  page: number,
  size: number,
  sort: string,
  termoBusca: string,
  filtrosAvancados: EmprestimoFilterParams,
) {
  return useLoanDayQuery(
    ['lista', page, size, sort, termoBusca, filtrosAvancados],
    () => {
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
    1000 * 60 * 1, // 1 minuto
  );
}

/** Contadores globais por status dos cartões-aba. */
export function useEmprestimoStatusSummary() {
  return useLoanDayQuery(
    ['status-summary'],
    getEmprestimoStatusSummary,
    1000 * 60 * 1, // 1 minuto
  );
}

export function useEmprestimosAtivosEAtrasados() {
  return useLoanDayQuery(
    ['ativos-atrasados'],
    buscarEmprestimosAtivosEAtrasados,
    1000 * 60 * 2, // 2 minutos
  );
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
