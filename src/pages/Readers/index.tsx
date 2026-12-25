import { useState, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Users } from 'lucide-react';

import { Modal } from '../../components/ui/Modal';
import {
  ListHeader,
  ListSearch,
  ListTable,
} from '../../components/ui/ListTable';
import { TableFooter } from '../../components/ui/TableFooter';
import { ReaderModalNew } from '../../features/readers/ReaderModalNew';
import { ReaderFilter } from '../../features/readers/ReaderFilter';
import { ModalReaderDetails } from '../../features/readers/ReaderModalDetails';
import { formatarNome, fromIsoDate } from '../../utils/formatters';
import { useTablePageSize } from '../../hooks/useTablePageSize';
import {
  useLeitores,
  useLeitorPenaltySummary,
} from '../../hooks/queries/useReaderQueries';
import { useLibraryConfig } from '../../contexts/LibraryConfigContext';

import { type ListaLeitor } from '../../services/readerService';

type StatusPenalidade =
  | 'sem-penalidade'
  | 'advertencia'
  | 'suspensao'
  | 'bloqueio'
  | 'banimento';

type LeitorDisplay = ListaLeitor & {
  nascimentoDate: Date | null;
  penalidadeStatus: StatusPenalidade;
};

function CheckIcon() {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function AlertCircleIcon() {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function BanIcon() {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="10" />
      <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
    </svg>
  );
}

export function LeitoresPage() {
  const { t, i18n } = useTranslation('reader');
  const { features } = useLibraryConfig();
  const [currentPage, setCurrentPage] = useState(1);
  const [termoBusca, setTermoBusca] = useState('');
  const [filtroAtivo, setFiltroAtivo] = useState('');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [filterParams, setFilterParams] = useState({
    penalidade: '',
    cursoNome: '',
    turno: '',
    modulo: '',
    dataNascimento: '',
  });
  const [activeFilters, setActiveFilters] = useState({});
  const [penaltyBadge, setPenaltyBadge] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDetalhesOpen, setIsDetalhesOpen] = useState(false);
  const [leitorSelecionado, setLeitorSelecionado] = useState<ListaLeitor | null>(
    null,
  );

  const [sortConfig] = useState<{
    key: keyof LeitorDisplay;
    direction: 'asc' | 'desc';
  }>({ key: 'nomeCompleto', direction: 'asc' });

  const tableContainerRef = useRef<HTMLDivElement>(null);
  const { pageSizeChoice, itemsPerPage, setPageSize } = useTablePageSize(
    'readers',
    tableContainerRef,
    { rowHeight: 48, footerHeight: 50 },
  );

  // Paginação é do servidor: trocar o tamanho tem que voltar para a página 1,
  // senão pedimos a página 7 de um conjunto que agora tem 3.
  const handlePageSizeChange = (value: Parameters<typeof setPageSize>[0]) => {
    setPageSize(value);
    setCurrentPage(1);
  };

  const mapSortKey: Record<string, string> = {
    penalidadeStatus: 'penaltyCode',
    cursoNome: 'course.name',
    nascimentoDate: 'birthDate',
    matricula: 'registrationNumber',
    nomeCompleto: 'fullName',
  };

  const sortKeyBackend = mapSortKey[sortConfig.key] || sortConfig.key;
  const sortString = `${sortKeyBackend},${sortConfig.direction}`;

  const {
    data: pageData,
    isLoading,
    isError,
    refetch,
  } = useLeitores(
    currentPage - 1,
    itemsPerPage,
    sortString,
    filtroAtivo,
    activeFilters,
  );

  const leitores = useMemo<LeitorDisplay[]>(() => {
    if (!pageData?.content) return [];

    const toStatusPenalidade = (status: string | null): StatusPenalidade => {
      if (status === null) return 'sem-penalidade';
      const lowerStatus = status.toLowerCase();
      switch (lowerStatus) {
        case 'advertencia':
        case 'suspensao':
        case 'bloqueio':
        case 'banimento':
          return lowerStatus as StatusPenalidade;
        default:
          return 'sem-penalidade';
      }
    };

    return pageData.content.map((dto) => ({
      ...dto,
      nascimentoDate: dto.dataNascimento
        ? fromIsoDate(dto.dataNascimento)
        : null,
      penalidadeStatus: toStatusPenalidade(dto.penalidade),
    }));
  }, [pageData]);

  // Contadores globais (server-side): antes contávamos a partir de `leitores`,
  // que é só a página carregada, então os cartões mostravam o total da página.
  const { data: penaltySummary } = useLeitorPenaltySummary();

  const statsCards = useMemo(() => {
    return [
      {
        key: 'no_penalty',
        icon: <CheckIcon />,
        tileClass: 'bg-emerald-100 dark:bg-emerald-500/10 text-emerald-600',
        ringClass: 'ring-emerald-400',
        label: t('legend.no_penalty'),
        total: penaltySummary?.noPenalty ?? 0,
        filterCode: '',
      },
      {
        key: 'warning',
        icon: <AlertCircleIcon />,
        tileClass: 'bg-amber-100 dark:bg-amber-500/10 text-amber-600',
        ringClass: 'ring-amber-400',
        label: t('legend.warning'),
        total: penaltySummary?.warning ?? 0,
        filterCode: 'ADVERTENCIA',
      },
      {
        key: 'suspension',
        icon: <ClockIcon />,
        tileClass: 'bg-orange-100 dark:bg-orange-500/10 text-orange-600',
        ringClass: 'ring-orange-400',
        label: t('legend.suspension'),
        total: penaltySummary?.suspension ?? 0,
        filterCode: 'SUSPENSAO',
      },
      {
        key: 'block',
        icon: <BanIcon />,
        tileClass: 'bg-red-100 dark:bg-red-500/10 text-red-600',
        ringClass: 'ring-red-400',
        label: t('legend.block'),
        total: penaltySummary?.block ?? 0,
        filterCode: 'BLOQUEIO',
      },
    ];
  }, [penaltySummary, t]);

  const handleBadgeFilter = (code: string) => {
    const next = code === '' ? '' : penaltyBadge === code ? '' : code;
    setPenaltyBadge(next);
    setCurrentPage(1);
    setTermoBusca('');
    setFiltroAtivo('');
    setActiveFilters(next ? { penalidade: next } : {});
  };

  const handleApplyFilters = () => {
    setCurrentPage(1);
    setActiveFilters(filterParams);
    setIsFilterOpen(false);
  };

  const handleClearFilters = () => {
    setCurrentPage(1);
    setFilterParams({
      penalidade: '',
      cursoNome: '',
      turno: '',
      modulo: '',
      dataNascimento: '',
    });
    setActiveFilters({});
    setIsFilterOpen(false);
  };

  const handleBusca = (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!termoBusca.trim()) return;
    setCurrentPage(1);
    setActiveFilters({});
    setFiltroAtivo(termoBusca);
  };

  const handleAbrirDetalhes = (leitor: ListaLeitor) => {
    setLeitorSelecionado(leitor);
    setIsDetalhesOpen(true);
  };

  const handleFecharDetalhes = (foiAtualizado?: boolean) => {
    setIsDetalhesOpen(false);
    setLeitorSelecionado(null);
    if (foiAtualizado) refetch();
  };

  const pillForStatus = (status: StatusPenalidade) => {
    switch (status) {
      case 'sem-penalidade':
        return { class: 'pill pill-success', label: t('penalty.no_penalty') };
      case 'advertencia':
        return { class: 'pill pill-warn', label: t('legend.warning') };
      case 'suspensao':
        return {
          class:
            'pill bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300',
          label: t('legend.suspension'),
        };
      case 'bloqueio':
        return { class: 'pill pill-danger', label: t('legend.block') };
      case 'banimento':
        return {
          class:
            'pill bg-gray-200 text-gray-800 dark:bg-gray-500/20 dark:text-gray-200',
          label: t('legend.ban'),
        };
      default:
        return { class: 'pill pill-info', label: status };
    }
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-5">
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)}>
        <Modal.Header title={t('modal.new.title')} />
        <ReaderModalNew
          onClose={() => setIsModalOpen(false)}
          onSuccess={refetch}
        />
      </Modal>

      <ModalReaderDetails
        isOpen={isDetalhesOpen}
        onClose={handleFecharDetalhes}
        leitor={leitorSelecionado}
      />

      <ListHeader
        namespace="reader"
        icon={Users}
        onNew={() => setIsModalOpen(true)}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {statsCards.map((card) => {
          const isActive =
            card.filterCode === ''
              ? penaltyBadge === ''
              : penaltyBadge === card.filterCode;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => handleBadgeFilter(card.filterCode)}
              aria-pressed={isActive}
              className={`flex items-center gap-3 rounded-xl border bg-white dark:bg-dark-card p-4 text-left transition hover:-translate-y-0.5 hover:shadow-card ${
                isActive
                  ? `border-transparent ring-2 ${card.ringClass}`
                  : 'border-gray-200/70 dark:border-white/5'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${card.tileClass}`}
              >
                {card.icon}
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  {card.label}
                </div>
                <div className="font-display font-bold text-xl text-gray-800 dark:text-white">
                  {card.total}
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
        }}
        placeholder={t('search.placeholder')}
        isFilterOpen={isFilterOpen}
        onToggleFilter={() => setIsFilterOpen((prev) => !prev)}
      >
        <ReaderFilter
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
          t('table.column.penalty'),
          t('table.column.registration'),
          t('table.column.name'),
          features.academicFields
            ? t('table.column.course')
            : t('table.column.category'),
          t('table.column.birth_date'),
          t('common:actions'),
        ]}
        isLoading={isLoading}
        error={isError ? t('error.load') : ''}
        rows={leitores.map((leitor) => {
          const pill = pillForStatus(leitor.penalidadeStatus);
          return (
            <tr
              key={leitor.matricula}
              className="border-t border-gray-100 dark:border-white/5 row-hover"
            >
              <td className="px-5 py-3 text-center">
                <span className={pill.class}>
                  <span className="dot" />
                  {pill.label}
                </span>
              </td>
              <td className="px-5 py-3 text-center font-mono text-xs text-gray-500">
                {leitor.matricula}
              </td>
              <td className="px-5 py-3">
                <div className="flex items-center justify-center gap-3">
                  <span className="font-semibold text-gray-800 dark:text-white truncate">
                    {formatarNome(leitor.nomeCompleto)}
                  </span>
                </div>
              </td>
              <td className="px-5 py-3 text-center text-gray-600 dark:text-gray-300">
                {features.academicFields
                  ? leitor.cursoNome
                  : leitor.readerCategory || '—'}
              </td>
              <td className="px-5 py-3 text-center text-gray-600 dark:text-gray-300 text-sm">
                {leitor.nascimentoDate?.toLocaleDateString(i18n.language) ??
                  '—'}
              </td>
              <td className="px-5 py-3 text-center">
                <button
                  type="button"
                  onClick={() => handleAbrirDetalhes(leitor)}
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
