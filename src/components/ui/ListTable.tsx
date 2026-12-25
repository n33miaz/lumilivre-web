import { type ComponentProps, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, type LucideIcon } from 'lucide-react';

import { TableSearch } from './TableSearch';

interface ListHeaderProps {
  /** Onde ficam os textos da tela (`page.*` e `button.new`). */
  namespace: 'loan' | 'reader' | 'contents';
  icon: LucideIcon;
  onNew: () => void;
}

/** Cabeçalho das telas de lista: título e botão de cadastro. */
export function ListHeader({ namespace, icon: Icon, onNew }: ListHeaderProps) {
  const { t } = useTranslation(namespace);
  return (
    <div className="shrink-0 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-lumi-primary/10 text-lumi-primary dark:bg-lumi-label/10 dark:text-lumi-label">
          <Icon className="h-6 w-6" />
        </span>
        <div>
          <div className="text-xs font-semibold tracking-wider text-lumi-primary dark:text-lumi-label uppercase">
            {t('page.eyebrow')}
          </div>
          <h1 className="font-display font-extrabold text-3xl text-gray-900 dark:text-white mt-1">
            {t('page.title')}
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            {t('page.subtitle')}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onNew}
        className="h-10 shrink-0 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md self-start sm:self-center"
      >
        <Plus size={16} strokeWidth={2.5} /> {t('button.new')}
      </button>
    </div>
  );
}

function SlidersIcon() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <line x1="21" y1="4" x2="14" y2="4" />
      <line x1="10" y1="4" x2="3" y2="4" />
      <line x1="21" y1="12" x2="12" y2="12" />
      <line x1="8" y1="12" x2="3" y2="12" />
      <line x1="21" y1="20" x2="16" y2="20" />
      <line x1="12" y1="20" x2="3" y2="20" />
      <circle cx="12" cy="4" r="2" fill="currentColor" />
      <circle cx="10" cy="12" r="2" fill="currentColor" />
      <circle cx="14" cy="20" r="2" fill="currentColor" />
    </svg>
  );
}

interface ListSearchProps extends ComponentProps<typeof TableSearch> {
  isFilterOpen: boolean;
  onToggleFilter: () => void;
  hasFilterIcon?: boolean;
  /** O painel de filtros. Montado sempre: quem decide render é o `usePresence`
      do `FilterPanel`; desmontar aqui mataria a animação de fechamento. */
  children: ReactNode;
}

export function ListSearch({
  isFilterOpen,
  onToggleFilter,
  hasFilterIcon = true,
  children,
  ...search
}: ListSearchProps) {
  const { t } = useTranslation('common');
  return (
    <div className="shrink-0 flex flex-col gap-3 lg:flex-row">
      <TableSearch className="flex-1" {...search} />
      <div className="relative shrink-0">
        <button
          id="filter-toggle-button"
          type="button"
          onClick={onToggleFilter}
          className={`h-11 w-full lg:w-auto px-4 rounded-xl bg-white dark:bg-dark-card border inline-flex items-center justify-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-200 transition-colors ${
            isFilterOpen
              ? 'border-lumi-primary ring-2 ring-lumi-primary'
              : 'border-gray-200 dark:border-white/10 hover:border-lumi-primary'
          }`}
        >
          {hasFilterIcon && <SlidersIcon />} {t('action.advanced_filter')}
        </button>
        {children}
      </div>
    </div>
  );
}

interface ListTableProps {
  ref: Ref<HTMLDivElement>;
  columns: string[];
  isLoading: boolean;
  /** Texto do erro de carga; vazio quando não houve erro. */
  error: string;
  rows: ReactNode[];
  /** O rodapé de paginação. */
  children: ReactNode;
}

export function ListTable({
  ref,
  columns,
  isLoading,
  error,
  rows,
  children,
}: ListTableProps) {
  const { t } = useTranslation('common');
  const message = isLoading ? '…' : error || (!rows.length && t('empty'));

  return (
    // Piso de altura só no mobile: com os cards de KPI e a busca ocupando a
    // tela pequena, "preencher a altura disponível" deixava a tabela com uma
    // linha. Abaixo de lg a página volta a rolar; em lg+ o piso sai e a tabela
    // encosta exatamente no rodapé.
    <div
      ref={ref}
      className="flex min-h-[22rem] flex-1 flex-col rounded-2xl bg-white dark:bg-dark-card border border-gray-200/70 dark:border-white/5 overflow-hidden lg:min-h-0"
    >
      <div className="tbl-scroll tbl-fill min-h-0 flex-1">
        <table className="w-full text-sm">
          <thead className="tbl-head-dark text-[11px] font-bold uppercase tracking-wider">
            <tr>
              {columns.map((column, index) => (
                <th key={index} className="text-center px-5 py-3.5">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {message ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className={`px-5 py-12 text-center ${
                    !isLoading && error ? 'text-red-500' : 'text-gray-400'
                  }`}
                >
                  {message}
                </td>
              </tr>
            ) : (
              rows
            )}
          </tbody>
        </table>
      </div>
      {children}
    </div>
  );
}
