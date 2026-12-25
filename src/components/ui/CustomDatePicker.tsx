import React, {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  forwardRef,
  useImperativeHandle,
  useCallback,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import CalendarIcon from '../../assets/icons/date.svg?react';
import ArrowLeftIcon from '../../assets/icons/arrow-left.svg?react';
import ArrowRightIcon from '../../assets/icons/arrow-right.svg?react';
import ArrowDropIcon from '../../assets/icons/arrow-drop.svg?react';
import { popupVisibility } from './popupVisibility';

import { toIsoDate } from '../../utils/formatters';

interface CustomDatePickerProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  label?: string;
  error?: string | null;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

const formatInputDate = (date: Date) => {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
};

const YEAR_COLUMNS = 4;

/** Quanto cada seta anda na lista de anos. */
const YEAR_STEPS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -YEAR_COLUMNS,
  ArrowDown: YEAR_COLUMNS,
};

export const CustomDatePicker = forwardRef<
  HTMLInputElement,
  CustomDatePickerProps
>(({ label, error, className = '', value, onChange, ...props }, ref) => {
  const { t, i18n } = useTranslation('common');
  const [isOpen, setIsOpen] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [viewDate, setViewDate] = useState(new Date());
  const [viewMode, setViewMode] = useState<'days' | 'years'>('days');
  /** Ano em que o foco está na lista; sem ele, vale o ano escolhido. */
  const [focusedYear, setFocusedYear] = useState<number | null>(null);

  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const [direction, setDirection] = useState<'down' | 'up'>('down');
  const weekdayLabels = [
    t('date.weekday_short_sun'),
    t('date.weekday_short_mon'),
    t('date.weekday_short_tue'),
    t('date.weekday_short_wed'),
    t('date.weekday_short_thu'),
    t('date.weekday_short_fri'),
    t('date.weekday_short_sat'),
  ];

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const calendarRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLButtonElement>(null);
  const yearStopRef = useRef<HTMLButtonElement>(null);
  /** O foco volta ao campo sem reabrir o calendário. */
  const keepClosedRef = useRef(false);

  useImperativeHandle(ref, () => inputRef.current as HTMLInputElement);

  useEffect(() => {
    if (value) {
      const [year, month, day] = String(value).split('-');
      if (year && month && day) {
        setInputValue(`${day}/${month}/${year}`);
        setViewDate(new Date(Number(year), Number(month) - 1, Number(day)));
      }
    } else {
      setInputValue('');
    }
  }, [value]);

  // --- Lógica de Posicionamento do Portal ---
  const updatePosition = useCallback(() => {
    if (containerRef.current && isOpen) {
      const rect = containerRef.current.getBoundingClientRect();
      const viewportHeight = window.innerHeight;

      const calendarHeight = 270;
      const margin = 4;

      const spaceBelow = viewportHeight - rect.bottom;
      const spaceAbove = rect.top;

      let newDirection: 'down' | 'up' = 'down';
      let top = rect.bottom + margin;

      if (spaceBelow < calendarHeight && spaceAbove > calendarHeight) {
        newDirection = 'up';
        top = rect.top - calendarHeight - margin;
      }

      setDirection(newDirection);

      // Rolar a lista de anos também passa por aqui; sem mudança de posição não
      // há nova renderização.
      setCoords((prev) =>
        prev.top === top && prev.left === rect.left
          ? prev
          : { top, left: rect.left },
      );
    }
  }, [isOpen]);

  // Listeners para reposicionar ao rolar ou redimensionar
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

  // A lista de anos abre no ano escolhido. O foco só vai para ele se já estava
  // no calendário: quem abriu com o mouse continua no campo.
  useLayoutEffect(() => {
    if (viewMode !== 'years') return;
    if (calendarRef.current?.contains(document.activeElement)) {
      yearStopRef.current?.focus({ preventScroll: true });
    }
    yearStopRef.current?.scrollIntoView({ block: 'center' });
  }, [viewMode]);

  // --- Fechar ao clicar fora ---
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;

      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        calendarRef.current &&
        !calendarRef.current.contains(target)
      ) {
        setIsOpen(false);
        setViewMode('days');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // --- Teclado ---

  const closeCalendar = () => {
    setIsOpen(false);
    setViewMode('days');
  };

  const closeToField = () => {
    closeCalendar();
    keepClosedRef.current = true;
    inputRef.current?.focus();
    keepClosedRef.current = false;
  };

  // O calendário é montado no `body`, longe do campo na ordem do Tab; aqui ele
  // entra logo depois do campo. Os eventos dele chegam ao contêiner porque o
  // React os propaga pela árvore de componentes, e não pela do DOM.
  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (!isOpen) return;

    if (event.key === 'Escape') {
      // Só o calendário fecha: nem o diálogo nem o painel em volta veem a tecla.
      event.preventDefault();
      event.stopPropagation();
      closeToField();
      return;
    }
    if (event.key !== 'Tab') return;

    const buttons = [
      ...(calendarRef.current?.querySelectorAll<HTMLButtonElement>(
        'button:not([tabindex="-1"])',
      ) ?? []),
    ];
    // No campo o índice é -1: Tab leva ao primeiro botão, e Shift+Tab sai.
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0 && event.shiftKey) return;
    const target = index + (event.shiftKey ? -1 : 1);

    if (target >= buttons.length) {
      // Sem `preventDefault`: com o foco no campo, o navegador (ou o diálogo)
      // segue para o controle depois dele.
      closeToField();
      return;
    }
    event.preventDefault();
    (buttons[target] ?? inputRef.current)?.focus();
  };

  // A lista de anos é uma só parada do Tab; dentro dela andam as setas.
  const handleYearKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;

    const years = [...event.currentTarget.querySelectorAll('button')];
    const index = years.indexOf(document.activeElement as HTMLButtonElement);
    let target: number;
    if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = years.length - 1;
    else if (event.key in YEAR_STEPS) target = index + YEAR_STEPS[event.key];
    else return;

    event.preventDefault();
    years[target]?.focus();
  };

  const handleBlur = (event: React.FocusEvent) => {
    const next = event.relatedTarget;
    if (
      next &&
      !containerRef.current?.contains(next) &&
      !calendarRef.current?.contains(next)
    ) {
      closeCalendar();
    }
  };

  // --- Lógica de Data ---

  const daysInMonth = (month: number, year: number) =>
    new Date(year, month + 1, 0).getDate();

  const getFirstDayOfMonth = (month: number, year: number) =>
    new Date(year, month, 1).getDay();

  const handleDateClick = (day: number) => {
    const newDate = new Date(viewDate.getFullYear(), viewDate.getMonth(), day);
    const isoDate = toIsoDate(newDate);
    const displayDate = formatInputDate(newDate);

    setInputValue(displayDate);
    triggerChange(isoDate);
    closeToField();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value.replace(/\D/g, '');

    if (val.length > 8) val = val.slice(0, 8);
    if (val.length >= 5) {
      val = `${val.slice(0, 2)}/${val.slice(2, 4)}/${val.slice(4)}`;
    } else if (val.length >= 3) {
      val = `${val.slice(0, 2)}/${val.slice(2)}`;
    }

    setInputValue(val);

    if (val.length === 10) {
      const [day, month, year] = val.split('/').map(Number);
      const dateObj = new Date(year, month - 1, day);

      if (
        dateObj.getFullYear() === year &&
        dateObj.getMonth() === month - 1 &&
        dateObj.getDate() === day
      ) {
        setViewDate(dateObj);
        const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        triggerChange(isoDate);
      }
    } else if (val === '') {
      triggerChange('');
    }
  };

  const triggerChange = (dateString: string) => {
    if (onChange && inputRef.current) {
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        'value',
      )?.set;

      if (nativeInputValueSetter) {
        nativeInputValueSetter.call(inputRef.current, dateString);
      }

      const event = new Event('change', { bubbles: true });
      inputRef.current.dispatchEvent(event);

      const syntheticEvent = {
        ...event,
        target: { ...inputRef.current, value: dateString, name: props.name },
        currentTarget: inputRef.current,
      } as unknown as React.ChangeEvent<HTMLInputElement>;

      onChange(syntheticEvent);
    }
  };

  const changeMonth = (offset: number) => {
    setViewDate(
      new Date(viewDate.getFullYear(), viewDate.getMonth() + offset, 1),
    );
  };

  const changeYear = (year: number) => {
    // O botão do ano sai da tela; o foco que estava nele passa para o título.
    if (calendarRef.current?.contains(document.activeElement)) {
      titleRef.current?.focus();
    }
    setViewDate(new Date(year, viewDate.getMonth(), 1));
    setViewMode('days');
  };

  const monthLabel = (offset = 0) => {
    const date = new Date(
      viewDate.getFullYear(),
      viewDate.getMonth() + offset,
      1,
    );
    return `${date.toLocaleString(i18n.language, { month: 'long' })} ${date.getFullYear()}`;
  };

  // --- Renderização do Calendário ---

  const renderDays = () => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const daysCount = daysInMonth(month, year);
    const startDay = getFirstDayOfMonth(month, year);

    const days = [];

    for (let i = 0; i < startDay; i++) {
      days.push(<div key={`empty-${i}`} className="w-8 h-8" />);
    }

    for (let d = 1; d <= daysCount; d++) {
      const currentDateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isSelected = String(value) === currentDateStr;
      const isToday =
        new Date().toDateString() === new Date(year, month, d).toDateString();

      days.push(
        <button
          key={d}
          type="button"
          onClick={() => handleDateClick(d)}
          className={`
            w-8 h-8 text-sm rounded-full flex items-center justify-center
            ${
              isSelected
                ? 'bg-lumi-primary text-white font-bold'
                : isToday
                  ? 'row-hover text-lumi-primary font-bold border border-lumi-primary'
                  : 'row-hover text-gray-700 dark:text-gray-200'
            }
          `}
        >
          {d}
        </button>,
      );
    }
    return days;
  };

  const renderYears = () => {
    const currentYear = new Date().getFullYear();
    const firstYear = currentYear - 100;
    const lastYear = currentYear + 10;
    const years = [];

    for (let y = firstYear; y <= lastYear; y++) {
      years.push(y);
    }

    // O ano digitado pode estar fora da lista; a parada fica na ponta dela.
    const yearStop = Math.min(
      Math.max(focusedYear ?? viewDate.getFullYear(), firstYear),
      lastYear,
    );

    return (
      <div
        onKeyDown={handleYearKeyDown}
        className="grid grid-cols-4 gap-2 max-h-60 overflow-y-auto custom-scrollbar p-2"
      >
        {years.map((y) => (
          <button
            key={y}
            type="button"
            onClick={() => changeYear(y)}
            onFocus={() => setFocusedYear(y)}
            tabIndex={y === yearStop ? 0 : -1}
            ref={y === yearStop ? yearStopRef : null}
            className={`
              row-hover py-2 text-sm rounded-md
              ${y === viewDate.getFullYear() ? 'bg-lumi-primary/10 text-lumi-primary font-bold' : 'text-gray-700 dark:text-gray-200'}
            `}
          >
            {y}
          </button>
        ))}
      </div>
    );
  };

  // --- Renderização do Portal ---
  const renderCalendarPortal = () => {
    const style: React.CSSProperties = {
      position: 'fixed',
      left: coords.left,
      zIndex: 9999,
      top: coords.top,
    };

    if (direction === 'down') {
      style.top = coords.top;
    } else {
      style.top = coords.top;
    }

    return createPortal(
      <div
        id={`datepicker-portal-${label || 'date'}`}
        ref={calendarRef}
        style={style}
        // Já no início da animação de saída, antes de o `invisible` valer.
        inert={!isOpen}
        className={`
          w-64 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-md shadow-xl overflow-hidden duration-150 ease-out
          ${direction === 'up' ? 'origin-bottom' : 'origin-top'}
          ${popupVisibility(isOpen)}
          ${
            isOpen
              ? 'scale-y-100 translate-y-0'
              : `scale-y-0 ${direction === 'up' ? 'translate-y-2' : '-translate-y-2'}`
          }
        `}
        onMouseDown={(e) => e.preventDefault()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-2 border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50">
          {viewMode === 'days' && (
            <button
              type="button"
              onClick={() => changeMonth(-1)}
              aria-label={monthLabel(-1)}
              className="row-hover p-1 rounded-full"
            >
              <ArrowLeftIcon className="w-4 h-4 text-gray-600 dark:text-gray-300" />
            </button>
          )}

          <button
            ref={titleRef}
            type="button"
            onClick={() => {
              setFocusedYear(null);
              setViewMode(viewMode === 'days' ? 'years' : 'days');
            }}
            className="flex items-center gap-1 text-sm font-bold text-gray-800 dark:text-white hover:text-lumi-primary"
          >
            {viewMode === 'days'
              ? monthLabel()
              : t('date.select_year')}
            <ArrowDropIcon
              className={`w-4 h-4 ${viewMode === 'years' ? 'rotate-180' : ''}`}
            />
          </button>

          {viewMode === 'days' && (
            <button
              type="button"
              onClick={() => changeMonth(1)}
              aria-label={monthLabel(1)}
              className="row-hover p-1 rounded-full"
            >
              <ArrowRightIcon className="w-4 h-4 text-gray-600 dark:text-gray-300" />
            </button>
          )}
        </div>

        {/* Corpo */}
        <div className="p-2">
          {viewMode === 'days' ? (
            <>
              <div className="grid grid-cols-7 mb-2 text-center">
                {weekdayLabels.map((day, i) => (
                  <span key={i} className="text-xs font-semibold text-gray-400">
                    {day}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1 justify-items-center">
                {renderDays()}
              </div>
            </>
          ) : (
            renderYears()
          )}
        </div>
      </div>,
      document.body,
    );
  };

  // --- Estilos ---

  const labelStyles =
    'block text-sm font-medium text-gray-700 dark:text-white mb-1';

  const hasValue = inputValue.length > 0;
  const iconColorClass = props.disabled
    ? 'text-gray-300 dark:text-gray-600'
    : isOpen || hasValue
      ? 'text-lumi-label'
      : 'text-gray-400';

  return (
    <div
      className={`relative w-full ${className}`}
      ref={containerRef}
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
    >
      {label && (
        <label htmlFor={props.id} className={labelStyles}>
          {label}
        </label>
      )}

      <div className="relative group">
        <input
          ref={inputRef}
          type="text"
          className={`
            w-full pl-3 pr-10 py-2 text-sm border rounded-md outline-none placeholder-gray-400 dark:placeholder-gray-500
            transition-[color,background-color,border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none
            ${
              props.disabled
                ? 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed border-gray-200 dark:border-gray-600'
                : error
                  ? 'bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 border-red-500 focus:border-red-500'
                  : `bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 border-gray-300 dark:border-gray-600 focus:border-lumi-primary dark:focus:border-lumi-primary ${isOpen ? 'border-lumi-primary ring-1 ring-lumi-primary' : ''}`
            }
          `}
          placeholder={t('date.format_hint')}
          value={inputValue}
          onChange={handleInputChange}
          onFocus={() =>
            !props.disabled && !keepClosedRef.current && setIsOpen(true)
          }
          autoComplete="off"
          maxLength={10}
          {...props}
        />

        <div
          className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 ${props.disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
          // Sem isto o foco iria para o diálogo em volta, o que fecha o
          // calendário, e o clique logo depois o abriria de novo.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            if (props.disabled) return;
            inputRef.current?.focus();
            setIsOpen(!isOpen);
          }}
        >
          <CalendarIcon
            className={`w-4 h-4 transition-colors ${iconColorClass}`}
          />
        </div>
      </div>

      {renderCalendarPortal()}

      {error && <span className="text-xs text-red-500 mt-1 ml-1">{error}</span>}
    </div>
  );
});

CustomDatePicker.displayName = 'CustomDatePicker';
