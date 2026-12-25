import { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Layers,
  PackageCheck,
} from 'lucide-react';

import { LoanFilter } from '../../features/loans/LoanFilter';
import { Modal } from '../../components/ui/Modal';
import {
  ListHeader,
  ListSearch,
  ListTable,
} from '../../components/ui/ListTable';
import { TableFooter } from '../../components/ui/TableFooter';
import { LoanModalNew } from '../../features/loans/LoanModalNew';
import { ModalLoanDetails } from '../../features/loans/LoanModalDetails';

import {
  useEmprestimos,
  useEmprestimoStatusSummary,
} from '../../hooks/queries/useLoanQueries';
import { type EmprestimoListagemDTO } from '../../services/loanService';
import { formatarNome, fromIsoDate, toLibraryDay } from '../../utils/formatters';
import { useTablePageSize } from '../../hooks/useTablePageSize';

type StatusEmprestimoDisplay =
  | 'ativo'
  | 'atrasado'
  | 'vence-hoje'
  | 'concluido';

type LoanTab = 'all' | StatusEmprestimoDisplay | 'solicitacoes';

interface EmprestimoDisplay {
  id: string;
  rawId: string;
  status: StatusEmprestimoDisplay;
  livro: string;
  isbn: string;
  tombo: string;
  leitor: string;
  matriculaLeitor: string;
  curso: string;
  emprestimo: string;
  devolucao: string;
  devolvido: string;
  devolvidoComAtraso: boolean;
  rawDataEmprestimo: string;
  rawDataDevolucao: string;
}

const formatarDia = (diaIso: string): string => {
  if (!diaIso) return '-';
  const [ano, mes, dia] = diaIso.split('-');
  return `${dia}/${mes}/${ano}`;
};

const cleanFilters = (filters: Record<string, unknown>) => {
  const cleaned: Record<string, unknown> = {};
  Object.keys(filters).forEach((key) => {
    if (
      filters[key] !== '' &&
      filters[key] !== null &&
      filters[key] !== undefined
    ) {
      cleaned[key] = filters[key];
    }
  });
  return cleaned;
};

const filtroVazioObj = {
  statusEmprestimo: '',
  dataEmprestimo: '',
  dataDevolucao: '',
  tombo: '',
  livroNome: '',
  leitorNome: '',
};

const filtroAtrasadosObj = {
  ...filtroVazioObj,
  statusEmprestimo: 'ATRASADO',
};

// Cada aba corresponde a um filtro de status resolvido no servidor. O valor viaja
// como statusEmprestimo; VENCE_HOJE é convertido em intervalo de datas pelo
// `filtersForHook`. Assim clicar numa aba filtra e pagina a base inteira.
const statusPorAba: Record<
  Exclude<LoanTab, 'all' | 'solicitacoes'>,
  string
> = {
  ativo: 'ATIVO',
  atrasado: 'ATRASADO',
  'vence-hoje': 'VENCE_HOJE',
  concluido: 'CONCLUIDO',
};

// Caminho inverso: um filtro de status aplicado (aba, painel ou deep-link) define
// qual aba fica destacada.
const abaPorStatus = (status: string): LoanTab => {
  switch (status) {
    case 'ATIVO':
      return 'ativo';
    case 'ATRASADO':
      return 'atrasado';
    case 'VENCE_HOJE':
      return 'vence-hoje';
    case 'CONCLUIDO':
      return 'concluido';
    default:
      return 'all';
  }
};

export function EmprestimosPage() {
  const { t } = useTranslation('loan');
  const [searchParams] = useSearchParams();

  const [sortConfig] = useState<{
    key: string;
    direction: 'asc' | 'desc';
  }>({ key: 'status', direction: 'asc' });

  const [currentPage, setCurrentPage] = useState(1);
  const [activeLoanTab, setActiveLoanTab] = useState<LoanTab>('all');
  const [termoBusca, setTermoBusca] = useState('');
  const [filtroAtivo, setFiltroAtivo] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDetalhesOpen, setIsDetalhesOpen] = useState(false);
  const [emprestimoSelecionado, setEmprestimoSelecionado] = useState<{
    id: string;
    leitorMatricula: string;
    livroIsbn: string;
    livroNome?: string;
    exemplarTombo: string;
    dataEmprestimo: string;
    dataDevolucao: string;
  } | null>(null);

  const [isFilterOpen, setIsFilterOpen] = useState(false);

  const [filterParams, setFilterParams] = useState(() => {
    if (searchParams.get('filtro') === 'atrasados') {
      return filtroAtrasadosObj;
    }
    return filtroVazioObj;
  });

  const [activeFilters, setActiveFilters] = useState(() => {
    if (searchParams.get('filtro') === 'atrasados') {
      return filtroAtrasadosObj;
    }
    return {};
  });

  useEffect(() => {
    const filtroUrl = searchParams.get('filtro');
    if (filtroUrl === 'atrasados') {
      setFilterParams(filtroAtrasadosObj);
      setActiveFilters(filtroAtrasadosObj);
      setActiveLoanTab('atrasado');
    }
  }, [searchParams]);

  const tableContainerRef = useRef<HTMLDivElement>(null);
  const { pageSizeChoice, itemsPerPage, setPageSize } = useTablePageSize(
    'loans',
    tableContainerRef,
    { rowHeight: 48, footerHeight: 50 },
  );

  // Paginação do servidor: novo tamanho volta para a primeira página.
  const handlePageSizeChange = (value: Parameters<typeof setPageSize>[0]) => {
    setPageSize(value);
    setCurrentPage(1);
  };

  const sortParam = useMemo(() => {
    const sortMap: Record<string, string> = {
      status: 'status',
      tombo: 'bookCopy.copyCode',
      livro: 'bookCopy.book.title',
      leitor: 'reader.fullName',
      emprestimo: 'borrowedAt',
      devolucao: 'dueAt',
    };
    const backendKey = sortMap[sortConfig.key] || sortConfig.key;
    return `${backendKey},${sortConfig.direction}`;
  }, [sortConfig]);

  // Fora dos memos: depois da meia-noite, o próximo render já usa o novo dia.
  const hoje = toLibraryDay(new Date());

  const filtersForHook = useMemo(() => {
    const filtrosParaApi: Record<string, unknown> = { ...activeFilters };
    if (filtrosParaApi.statusEmprestimo === 'VENCE_HOJE') {
      filtrosParaApi.dataDevolucao = hoje;
      filtrosParaApi.dataDevolucaoInicio = hoje;
      delete filtrosParaApi.statusEmprestimo;
    }
    return cleanFilters(filtrosParaApi);
  }, [activeFilters, hoje]);

  const {
    data: pageData,
    isLoading,
    error,
    refetch,
  } = useEmprestimos(
    currentPage - 1,
    itemsPerPage,
    sortParam,
    filtroAtivo,
    filtersForHook,
  );

  // Contadores das abas vêm da base inteira (server-side), não da página.
  const { data: statusSummary } = useEmprestimoStatusSummary();

  const emprestimos = useMemo<EmprestimoDisplay[]>(() => {
    if (!pageData?.content) return [];
    const inicioDeHoje = fromIsoDate(hoje).getTime();

    return pageData.content.map(
      (item: EmprestimoListagemDTO, index: number) => {
        const diaEmprestimo = toLibraryDay(item.dataEmprestimo);
        const diaDevolucao = toLibraryDay(item.dataDevolucao);
        const diaRetorno = toLibraryDay(item.dataRetorno);

        const prazo = fromIsoDate(diaDevolucao).getTime();
        const devolvidoComAtraso =
          !!diaRetorno && fromIsoDate(diaRetorno).getTime() > prazo;

        let status: StatusEmprestimoDisplay;
        if (item.statusEmprestimo === 'CONCLUIDO') {
          status = 'concluido';
        } else if (
          item.statusEmprestimo === 'ATRASADO' ||
          prazo < inicioDeHoje
        ) {
          status = 'atrasado';
        } else if (prazo === inicioDeHoje) {
          status = 'vence-hoje';
        } else {
          status = 'ativo';
        }

        return {
          id: item.id || `${item.livroTombo}-${index}`,
          rawId: item.id,
          status,
          livro: item.livroNome,
          isbn: '',
          tombo: item.livroTombo,
          leitor: item.nomeLeitor,
          matriculaLeitor: item.matriculaLeitor,
          curso: item.curso || '-',
          emprestimo: formatarDia(diaEmprestimo),
          devolucao: formatarDia(diaDevolucao),
          devolvido: formatarDia(diaRetorno),
          devolvidoComAtraso,
          rawDataEmprestimo: diaEmprestimo,
          rawDataDevolucao: diaDevolucao,
        };
      },
    );
  }, [pageData, hoje]);

  const statusPill = (status: StatusEmprestimoDisplay) => {
    switch (status) {
      case 'ativo':
        return { class: 'pill pill-success', label: t('legend.active') };
      case 'atrasado':
        return { class: 'pill pill-danger', label: t('legend.overdue') };
      case 'vence-hoje':
        return { class: 'pill pill-warn', label: t('legend.due_today') };
      case 'concluido':
        return {
          class:
            'pill bg-gray-200 text-gray-700 dark:bg-gray-500/20 dark:text-gray-200',
          label: t('legend.completed'),
        };
    }
  };

  const statusBadges = useMemo(() => {
    return [
      {
        value: 'all' as LoanTab,
        label: t('tabs.all'),
        total: statusSummary?.all ?? 0,
        icon: <Layers className="h-5 w-5" />,
        tile: 'bg-lumi-primary/10 text-lumi-primary dark:bg-lumi-label/10 dark:text-lumi-label',
        ring: 'ring-lumi-primary',
      },
      {
        value: 'ativo' as LoanTab,
        label: t('tabs.active'),
        total: statusSummary?.active ?? 0,
        icon: <CheckCircle2 className="h-5 w-5" />,
        tile: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/10',
        ring: 'ring-emerald-400',
      },
      {
        value: 'atrasado' as LoanTab,
        label: t('tabs.overdue'),
        total: statusSummary?.overdue ?? 0,
        icon: <AlertTriangle className="h-5 w-5" />,
        tile: 'bg-red-100 text-red-600 dark:bg-red-500/10',
        ring: 'ring-red-400',
      },
      {
        value: 'vence-hoje' as LoanTab,
        label: t('tabs.due_today'),
        total: statusSummary?.dueToday ?? 0,
        icon: <Clock className="h-5 w-5" />,
        tile: 'bg-amber-100 text-amber-600 dark:bg-amber-500/10',
        ring: 'ring-amber-400',
      },
      {
        value: 'concluido' as LoanTab,
        label: t('tabs.completed'),
        total: statusSummary?.completed ?? 0,
        icon: <PackageCheck className="h-5 w-5" />,
        tile: 'bg-gray-200 text-gray-600 dark:bg-gray-500/20 dark:text-gray-300',
        ring: 'ring-gray-400',
      },
    ];
  }, [statusSummary, t]);

  // Clicar numa aba filtra a base inteira no servidor (não só a página): define o
  // statusEmprestimo que a query envia e limpa a busca textual, como o painel de
  // filtros já faz. A aba 'all' zera o filtro e volta à listagem completa.
  const handleSelectTab = (tab: LoanTab) => {
    setActiveLoanTab(tab);
    setCurrentPage(1);
    setTermoBusca('');
    setFiltroAtivo('');
    if (tab === 'all' || tab === 'solicitacoes') {
      setFilterParams(filtroVazioObj);
      setActiveFilters({});
      return;
    }
    const status = statusPorAba[tab];
    setFilterParams({ ...filtroVazioObj, statusEmprestimo: status });
    setActiveFilters({ statusEmprestimo: status });
  };

  const handleBusca = (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!termoBusca.trim()) return;
    setCurrentPage(1);
    setActiveLoanTab('all');
    setFilterParams(filtroVazioObj);
    setActiveFilters({});
    setFiltroAtivo(termoBusca);
  };

  const handleApplyFilters = () => {
    setCurrentPage(1);
    setTermoBusca('');
    setFiltroAtivo('');
    setActiveFilters(filterParams);
    // A aba destacada acompanha o status escolhido no painel (ou volta a 'all').
    setActiveLoanTab(abaPorStatus(filterParams.statusEmprestimo));
    setIsFilterOpen(false);
  };

  const handleClearFilters = () => {
    setCurrentPage(1);
    setActiveLoanTab('all');
    setFilterParams(filtroVazioObj);
    setActiveFilters({});
    setIsFilterOpen(false);
  };

  const handleAbrirDetalhes = (item: EmprestimoDisplay) => {
    setEmprestimoSelecionado({
      id: item.rawId,
      leitorMatricula: item.matriculaLeitor,
      livroIsbn: item.isbn,
      livroNome: item.livro,
      exemplarTombo: item.tombo,
      dataEmprestimo: item.rawDataEmprestimo,
      dataDevolucao: item.rawDataDevolucao,
    });
    setIsDetalhesOpen(true);
  };

  const handleFecharDetalhes = (foiAtualizado?: boolean) => {
    setIsDetalhesOpen(false);
    if (foiAtualizado) refetch();
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-5">
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)}>
        <Modal.Header title={t('modal.new.title')} />
        <LoanModalNew
          onClose={() => setIsModalOpen(false)}
          onSuccess={refetch}
        />
      </Modal>

      <ModalLoanDetails
        isOpen={isDetalhesOpen}
        onClose={handleFecharDetalhes}
        emprestimo={emprestimoSelecionado}
      />

      <ListHeader
        namespace="loan"
        icon={ArrowRightLeft}
        onNew={() => setIsModalOpen(true)}
      />

      <div
        role="group"
        aria-label={t('tabs.aria')}
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
      >
        {statusBadges.map((badge) => {
          const active = activeLoanTab === badge.value;
          return (
            <button
              key={badge.value}
              type="button"
              aria-pressed={active}
              onClick={() => handleSelectTab(badge.value)}
              className={`flex items-center gap-3 rounded-xl border bg-white dark:bg-dark-card p-4 text-left transition hover:-translate-y-0.5 hover:shadow-card ${
                active
                  ? `border-transparent ring-2 ${badge.ring}`
                  : 'border-gray-200/70 dark:border-white/5'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${badge.tile}`}
              >
                {badge.icon}
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  {badge.label}
                </div>
                <div className="font-display font-bold text-xl text-gray-800 dark:text-white">
                  {badge.total}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <ListSearch
        value={termoBusca}
        onChange={setTermoBusca}
        onSubmit={handleBusca}
        onClear={() => {
          setTermoBusca('');
          setFiltroAtivo('');
          setCurrentPage(1);
          setActiveLoanTab('all');
          setFilterParams(filtroVazioObj);
          setActiveFilters({});
        }}
        placeholder={t('search.placeholder')}
        isFilterOpen={isFilterOpen}
        onToggleFilter={() => setIsFilterOpen((prev) => !prev)}
      >
        <LoanFilter
          isOpen={isFilterOpen}
          onClose={() => setIsFilterOpen(false)}
          filters={filterParams}
          onFilterChange={(field, value) =>
            setFilterParams((prev) => ({ ...prev, [field]: value }))
          }
          onApply={handleApplyFilters}
          onClear={handleClearFilters}
        />
      </ListSearch>

      <ListTable
        ref={tableContainerRef}
        columns={[
          t('table.column.status'),
          t('table.column.copy_code'),
          t('table.column.book'),
          t('table.column.reader'),
          t('table.column.borrowed_at'),
          t('table.column.returned_at'),
          t('table.column.agreed'),
          t('common:actions'),
        ]}
        isLoading={isLoading}
        error={error ? t('error.load') : ''}
        rows={emprestimos.map((emp) => {
          const pill = statusPill(emp.status);
          return (
            <tr
              key={emp.id}
              className="border-t border-gray-100 dark:border-white/5 row-hover"
            >
              <td className="px-5 py-3 text-center">
                <span className={pill.class}>
                  <span className="dot" />
                  {pill.label}
                </span>
              </td>
              <td className="px-5 py-3 text-center font-mono text-xs text-gray-500">
                {emp.tombo}
              </td>
              <td className="px-5 py-3 text-center text-gray-700 dark:text-gray-200 max-w-[260px] truncate">
                {emp.livro}
              </td>
              <td className="px-5 py-3 text-center font-semibold text-gray-800 dark:text-white truncate">
                {formatarNome(emp.leitor)}
              </td>
              <td className="px-5 py-3 text-center text-gray-600 dark:text-gray-300 text-sm">
                {emp.emprestimo}
              </td>
              <td className="px-5 py-3 text-center text-sm">
                {emp.devolvido && emp.devolvido !== '-' ? (
                  <span
                    className={`font-semibold ${
                      emp.devolvidoComAtraso
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                    title={
                      emp.devolvidoComAtraso ? t('returned_late') : undefined
                    }
                  >
                    {emp.devolvido}
                  </span>
                ) : (
                  <span className="text-gray-400">—</span>
                )}
              </td>
              <td className="px-5 py-3 text-center font-semibold text-gray-800 dark:text-white">
                {emp.devolucao}
              </td>
              <td className="px-5 py-3 text-center">
                <button
                  type="button"
                  onClick={() => handleAbrirDetalhes(emp)}
                  className="pill pill-purple hover:bg-lumi-primary hover:text-white"
                >
                  {t('common:button.details')}
                </button>
              </td>
            </tr>
          );
        })}
      >
        <TableFooter
          allowAutoPageSize
          pageSizeValue={pageSizeChoice}
          onPageSizeChange={handlePageSizeChange}
          legendItems={[
            { color: 'bg-emerald-500', label: t('legend.active') },
            { color: 'bg-red-500', label: t('legend.overdue') },
            { color: 'bg-amber-500', label: t('legend.due_today') },
            { color: 'bg-gray-400', label: t('legend.completed') },
          ]}
          pagination={{
            currentPage,
            totalPages: pageData?.totalPages ?? 1,
            itemsPerPage,
            totalItems: pageData?.totalElements ?? 0,
          }}
          onPageChange={setCurrentPage}
        />
      </ListTable>
    </section>
  );
}
