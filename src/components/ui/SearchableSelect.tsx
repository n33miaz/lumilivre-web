import React, {
  useState,
  useRef,
  useEffect,
  useMemo,
  useLayoutEffect,
  useId,
  useCallback,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import ArrowIcon from '../../assets/icons/arrow-drop.svg?react';
import SearchIcon from '../../assets/icons/search.svg?react';
import CloseIcon from '../../assets/icons/close.svg?react';
import { popupVisibility } from './popupVisibility';

interface Option {
  label: string;
  value: string | number;
}

interface SearchableSelectProps {
  value: string | number;
  onChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  label?: string;
  className?: string;
  disabled?: boolean;
  isLoading?: boolean;
  onLoadMore?: () => void;
}

const ITEMS_PER_BATCH = 25;
const SCROLL_THRESHOLD = 50;

export function SearchableSelect({
  value,
  onChange,
  options,
  placeholder,
  label,
  className = '',
  disabled = false,
  isLoading = false,
  onLoadMore,
}: SearchableSelectProps) {
  const { t } = useTranslation('common');
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const [displayLimit, setDisplayLimit] = useState(ITEMS_PER_BATCH);

  const [coords, setCoords] = useState({ top: 0, left: 0, width: 0 });

  const uniqueId = useId();
  const portalId = `dropdown-portal-${uniqueId}`;

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const updatePosition = useCallback(() => {
    if (containerRef.current && isOpen) {
      const rect = containerRef.current.getBoundingClientRect();
      setCoords({
        top: rect.bottom + 6,
        left: rect.left,
        width: rect.width,
      });
    }
  }, [isOpen]);

  useLayoutEffect(() => {
    if (isOpen) {
      updatePosition();
      window.addEventListener('scroll', updatePosition, true);
      window.addEventListener('resize', updatePosition);
    }
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;

      const dropdownElement = document.getElementById(portalId);

      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        dropdownElement &&
        !dropdownElement.contains(target)
      ) {
        setIsOpen(false);
        setSearchTerm('');
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, portalId]);

  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      const frame = requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
      setDisplayLimit(ITEMS_PER_BATCH);
      return () => cancelAnimationFrame(frame);
    }
  }, [isOpen]);

  useEffect(() => {
    setDisplayLimit(ITEMS_PER_BATCH);
    setHighlightedIndex(0);
  }, [searchTerm]);

  const selectedOption = useMemo(() => {
    return options.find((opt) => String(opt.value) === String(value));
  }, [options, value]);

  const filteredOptions = useMemo(() => {
    if (!searchTerm) return options;
    return options.filter((opt) =>
      opt.label.toLowerCase().includes(searchTerm.toLowerCase()),
    );
  }, [options, searchTerm]);

  const visibleOptions = useMemo(() => {
    return filteredOptions.slice(0, displayLimit);
  }, [filteredOptions, displayLimit]);

  // A busca some junto com a lista; o foco que estava nela passa para o campo.
  const closeToTrigger = () => {
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const handleSelect = (optionValue: string | number) => {
    onChange(String(optionValue));
    setSearchTerm('');
    closeToTrigger();
  };

  const handleClear = () => {
    onChange('');
    // Sem valor, o botão de limpar sai da tela.
    triggerRef.current?.focus();
  };

  const handleScroll = (e: React.UIEvent<HTMLUListElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;

    if (scrollHeight - scrollTop - clientHeight < SCROLL_THRESHOLD) {
      if (displayLimit < filteredOptions.length) {
        setDisplayLimit((prev) => prev + ITEMS_PER_BATCH);
      } else if (onLoadMore && !isLoading) {
        onLoadMore();
      }
    }
  };

  // Navegação por Teclado
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'Enter' || e.key === 'ArrowDown') {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlightedIndex((prev) =>
          prev < visibleOptions.length - 1 ? prev + 1 : prev,
        );
        scrollIntoView(highlightedIndex + 1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : 0));
        scrollIntoView(highlightedIndex - 1);
        break;
      case 'Enter':
        e.preventDefault();
        if (visibleOptions[highlightedIndex]) {
          handleSelect(visibleOptions[highlightedIndex].value);
        }
        break;
      case 'Escape':
        e.preventDefault();
        closeToTrigger();
        break;
      case 'Tab':
        // Shift+Tab na busca volta para o campo. Nos outros casos o navegador
        // (ou o diálogo) segue a partir do campo.
        if (e.shiftKey && e.target === searchInputRef.current) {
          e.preventDefault();
        }
        closeToTrigger();
        break;
    }
  };

  const scrollIntoView = (index: number) => {
    if (listRef.current) {
      const element = listRef.current.children[index] as HTMLElement;
      if (element) {
        element.scrollIntoView({ block: 'nearest' });
      }
    }
  };

  const hasValue = value !== '' && value !== null && value !== undefined;
  const canClear = hasValue && !disabled;
  const resolvedPlaceholder = placeholder ?? t('select');
  const arrowColorClass =
    isOpen || (hasValue && !disabled) ? 'text-lumi-label' : 'text-gray-400';
  const labelStyles =
    'block text-sm font-medium text-gray-700 dark:text-white mb-1';

  const renderDropdown = () => {
    return createPortal(
      <div
        id={portalId}
        style={{
          position: 'fixed',
          top: coords.top,
          left: coords.left,
          width: coords.width,
          maxHeight: '240px',
          zIndex: 9999,
        }}
        className={`
          flex flex-col bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-md shadow-xl overflow-hidden origin-top duration-150 ease-out
          ${popupVisibility(isOpen)}
          ${isOpen ? 'scale-y-100 translate-y-0' : 'scale-y-95 -translate-y-2'}
        `}
        onMouseDown={(e) => e.preventDefault()}
      >
        {/* Campo de Busca */}
        <div className="p-2 border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 shrink-0">
          <div className="relative">
            <SearchIcon className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              ref={searchInputRef}
              type="text"
              className="w-full pl-8 pr-3 py-1.5 text-sm bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-lumi-primary text-gray-800 dark:text-gray-100 placeholder-gray-400 transition-[color,background-color,border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none"
              placeholder={t('search')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={handleKeyDown}
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>

        {/* Lista de Opções */}
        <ul
          ref={listRef}
          className="flex-1 overflow-y-auto custom-scrollbar py-1"
          onScroll={handleScroll}
        >
          {visibleOptions.length === 0 && !isLoading ? (
            <li className="px-4 py-3 text-sm text-gray-500 dark:text-gray-400 text-center italic">
              {t('empty')}
            </li>
          ) : (
            visibleOptions.map((option, index) => {
              const isSelected = String(value) === String(option.value);
              const isHighlighted = index === highlightedIndex;

              return (
                <li key={`${option.value}-${index}`}>
                  <button
                    type="button"
                    onClick={() => handleSelect(option.value)}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    className={`
                      row-hover w-full text-left px-4 py-2 text-sm
                      ${
                        isSelected
                          ? 'bg-lumi-primary/10 text-lumi-primary font-bold'
                          : 'text-gray-700 dark:text-gray-200'
                      }
                      ${
                        isHighlighted && !isSelected
                          ? 'bg-gray-100 dark:bg-gray-700'
                          : ''
                      }
                    `}
                  >
                    {option.label}
                  </button>
                </li>
              );
            })
          )}

          {isLoading && (
            <li className="px-4 py-2 text-xs text-gray-400 text-center animate-pulse">
              {t('loading')}
            </li>
          )}
        </ul>
      </div>,
      document.body,
    );
  };

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      {label && <label className={labelStyles}>{label}</label>}

      {/* O fundo fica no contêiner para o realce cobrir o campo inteiro também
          com o ponteiro no botão de limpar. */}
      <div
        className={`relative rounded-md ${
          disabled
            ? 'bg-gray-100 dark:bg-gray-700'
            : 'row-hover bg-white dark:bg-gray-800'
        }`}
      >
        <button
          ref={triggerRef}
          type="button"
          onClick={() => !disabled && setIsOpen(!isOpen)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          className={`
            flex items-center justify-between w-full px-3 py-2 text-sm border rounded-md
            ${
              disabled
                ? 'cursor-not-allowed text-gray-400 border-gray-200 dark:border-gray-600'
                : 'cursor-pointer border-gray-300 dark:border-gray-600 focus:ring-2 focus:ring-lumi-primary focus:border-lumi-primary'
            }
            ${isOpen ? 'ring-2 ring-lumi-primary border-lumi-primary' : ''}
          `}
        >
          <div className="flex items-center gap-2 truncate">
            <span
              className={`truncate ${
                !selectedOption
                  ? 'text-gray-500 dark:text-gray-400'
                  : 'text-gray-700 dark:text-gray-200'
              }`}
            >
              {selectedOption ? selectedOption.label : resolvedPlaceholder}
            </span>
          </div>

          <div className="flex items-center gap-1 ml-2">
            {/* Lugar do botão de limpar, que fica por cima. */}
            {canClear && <span className="w-5 h-5" />}

            <span
              className={`text-[10px] flex items-center ${arrowColorClass}`}
            >
              <ArrowIcon
                className={`w-4 h-4 fill-current ${isOpen ? 'rotate-180' : ''}`}
              />
            </span>
          </div>
        </button>

        {canClear && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-[33px] top-1/2 -translate-y-1/2 p-0.5 rounded-full hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-400 hover:text-red-500 flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-lumi-primary"
            title={t('action.clear_selection')}
            aria-label={t('action.clear_selection')}
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        )}
      </div>

      {renderDropdown()}
    </div>
  );
}
