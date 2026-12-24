import { useEffect, useRef } from 'react';

const FOCUSABLE = 'button, a[href], input, select, textarea, [tabindex]';

/** Tudo que o Tab alcança dentro do diálogo, na ordem em que aparece no DOM. */
const getTabbables = (dialog: HTMLElement) =>
  [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (element) =>
      element.tabIndex >= 0 &&
      !element.matches(':disabled') &&
      // O jsdom não implementa `checkVisibility`; lá, tudo conta como visível.
      (element.checkVisibility?.({ visibilityProperty: true }) ?? true),
  );

interface OpenDialog {
  element: HTMLElement;
  returnFocus: HTMLElement | null;
  /** Último elemento que teve foco dentro do diálogo. */
  lastFocused: Element | null;
  onEscape: () => void;
}

/** Diálogos abertos, do primeiro ao mais recente. Só o último responde. */
const openDialogs: OpenDialog[] = [];

/** Há um diálogo aberto? Para os atalhos da página, que esperam ele fechar. */
export const isDialogOpen = () => openDialogs.length > 0;

const trapTab = (event: KeyboardEvent, dialog: OpenDialog) => {
  const { element } = dialog;
  const tabbables = getTabbables(element);
  if (tabbables.length === 0) {
    event.preventDefault();
    element.focus();
    return;
  }

  const first = tabbables[0];
  const last = tabbables[tabbables.length - 1];
  const active = document.activeElement;
  let target: HTMLElement | undefined;

  if (active === element) {
    target = event.shiftKey ? last : first;
  } else if (!element.contains(active)) {
    // As listas de seleção são montadas no `body`, fora do diálogo. O Tab dado
    // nelas continua a partir do campo que as abriu, sem recomeçar do topo.
    const index = tabbables.findIndex((item) => item === dialog.lastFocused);
    target = event.shiftKey
      ? (tabbables[index] ?? last)
      : (tabbables[index + 1] ?? first);
  } else if (event.shiftKey && active === first) {
    target = last;
  } else if (!event.shiftKey && active === last) {
    target = first;
  }

  if (!target) return;
  event.preventDefault();
  target.focus();
};

// Um ouvinte só para a pilha inteira: com um por diálogo, o Esc que fecha o de
// cima ainda chegaria ao de baixo, que a essa altura já seria o primeiro.
//
// Na fase de bolha, para uma lista aberta dentro do diálogo tratar o próprio
// Esc antes; ela avisa com `preventDefault` e o diálogo continua aberto.
const handleKeyDown = (event: KeyboardEvent) => {
  const top = openDialogs[openDialogs.length - 1];
  if (!top || event.defaultPrevented) return;

  if (event.key === 'Escape') {
    event.stopPropagation();
    // Tecla segurada: fecharia uma janela atrás da outra.
    if (!event.repeat) top.onEscape();
  } else if (event.key === 'Tab') {
    trapTab(event, top);
  }
};

const handleFocusIn = (event: FocusEvent) => {
  const top = openDialogs[openDialogs.length - 1];
  const target = event.target as Element;
  if (top?.element.contains(target)) top.lastFocused = target;
};

const addDialog = (dialog: OpenDialog) => {
  if (openDialogs.length === 0) {
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('focusin', handleFocusIn);
  }
  openDialogs.push(dialog);
};

const removeDialog = (dialog: OpenDialog) => {
  const index = openDialogs.indexOf(dialog);
  const above = openDialogs[index + 1];
  openDialogs.splice(index, 1);

  if (openDialogs.length === 0) {
    document.removeEventListener('keydown', handleKeyDown);
    document.removeEventListener('focusin', handleFocusIn);
  }

  if (above) {
    // Fechou por baixo de outro: o foco fica no de cima, que passa a devolvê-lo
    // para onde este devolveria.
    above.returnFocus = dialog.returnFocus;
  } else {
    dialog.returnFocus?.focus();
  }
};

/**
 * Teclado de um diálogo modal: o foco entra ao abrir, circula com Tab e volta
 * de onde saiu ao fechar; Esc chama `onEscape`. Com um diálogo sobre outro, só
 * o de cima responde.
 *
 * O elemento que recebe o ref precisa de `tabIndex={-1}` e já estar no DOM
 * quando `active` vira `true`.
 */
export function useDialogKeyboard<T extends HTMLElement>(
  active: boolean,
  onEscape: () => void,
) {
  const dialogRef = useRef<T>(null);
  const onEscapeRef = useRef(onEscape);

  useEffect(() => {
    onEscapeRef.current = onEscape;
  }, [onEscape]);

  useEffect(() => {
    const element = dialogRef.current;
    if (!active || !element) return;

    const dialog: OpenDialog = {
      element,
      returnFocus: document.activeElement as HTMLElement | null,
      lastFocused: null,
      onEscape: () => onEscapeRef.current(),
    };
    addDialog(dialog);
    // Foco no próprio diálogo, e não no primeiro botão: assim o leitor de tela
    // anuncia o título antes de oferecer uma ação.
    element.focus();

    return () => removeDialog(dialog);
  }, [active]);

  return dialogRef;
}
