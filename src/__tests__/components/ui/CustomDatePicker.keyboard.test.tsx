import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { CustomDatePicker } from '../../../components/ui/CustomDatePicker';
import { Modal } from '../../../components/ui/Modal';

const press = (key: string, shiftKey = false) =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key, shiftKey });

const button = (name: string) => screen.getByRole('button', { name });
const field = () => screen.getByPlaceholderText('dia/mês/ano');
const calendar = () =>
  document.querySelector<HTMLElement>('[id^="datepicker-portal-"]')!;
const isOpen = () => !calendar().classList.contains('invisible');

/** O clique do navegador: apertar o botão do mouse já muda o foco. */
const clickWithMouse = (target: Element) => {
  if (fireEvent.mouseDown(target)) {
    const focusable = target.closest<HTMLElement>('button, input, [tabindex]');
    act(() =>
      focusable
        ? focusable.focus()
        : (document.activeElement as HTMLElement).blur(),
    );
  }
  fireEvent.mouseUp(target);
  fireEvent.click(target);
};

const onClose = vi.fn();
const onChange = vi.fn();

function Picker() {
  const [value, setValue] = useState('2026-03-10');
  return (
    <CustomDatePicker
      value={value}
      onChange={(event) => {
        setValue(event.target.value);
        onChange(event.target.value);
      }}
    />
  );
}

// O jsdom não implementa a rolagem até o ano escolhido.
beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

const places = {
  'dentro de uma janela': () =>
    render(
      <Modal isOpen onClose={onClose} preventClose={false}>
        <button>Antes</button>
        <Picker />
        <button>Depois</button>
      </Modal>,
    ),
  'fora de uma janela': () =>
    render(
      <>
        <button>Antes</button>
        <Picker />
        <button>Depois</button>
      </>,
    ),
};

describe.each(Object.entries(places))('calendário %s', (_, open) => {
  beforeEach(() => {
    vi.clearAllMocks();
    open();
    act(() => field().focus());
  });

  it('Tab no campo entra no calendário e anda botão a botão', () => {
    expect(press('Tab')).toBe(false);
    const buttons = [...calendar().querySelectorAll('button')];
    expect(buttons[0]).toHaveFocus();

    press('Tab');
    expect(buttons[1]).toHaveFocus();
    press('Tab', true);
    expect(buttons[0]).toHaveFocus();
    expect(isOpen()).toBe(true);
  });

  it('Shift+Tab no primeiro botão volta para o campo', () => {
    press('Tab');
    expect(calendar()).toContainElement(document.activeElement as HTMLElement);

    press('Tab', true);
    expect(field()).toHaveFocus();
    expect(isOpen()).toBe(true);
  });

  it('Tab no último dia segue a partir do campo, com o calendário fechado', () => {
    act(() => button('31').focus());

    // `true` = o navegador ainda move o foco, agora a partir do campo.
    expect(press('Tab')).toBe(true);
    expect(field()).toHaveFocus();
    expect(isOpen()).toBe(false);
  });

  it('Escape fecha só o calendário e devolve o foco ao campo', () => {
    const onPageKey = vi.fn();
    document.addEventListener('keydown', onPageKey);
    act(() => button('15').focus());

    press('Escape');
    document.removeEventListener('keydown', onPageKey);

    expect(isOpen()).toBe(false);
    expect(field()).toHaveFocus();
    expect(onPageKey).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('Escape no próprio campo também fecha só o calendário', () => {
    press('Escape');

    expect(isOpen()).toBe(false);
    expect(field()).toHaveFocus();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('escolher um dia fecha o calendário e devolve o foco ao campo', () => {
    act(() => button('15').focus());
    // O navegador traduz o Enter num botão em clique.
    fireEvent.click(document.activeElement!);

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(field()).toHaveValue('15/03/2026');
    expect(isOpen()).toBe(false);
    expect(field()).toHaveFocus();
  });

  it('escolher um ano mantém o foco no calendário', () => {
    const title = button('março 2026');
    act(() => title.focus());
    fireEvent.click(title);
    act(() => button('2024').focus());
    fireEvent.click(document.activeElement!);

    expect(button('março 2024')).toHaveFocus();
  });

  it('fecha quando o foco vai para outro campo', () => {
    expect(isOpen()).toBe(true);
    act(() => button('Depois').focus());
    expect(isOpen()).toBe(false);
  });

  it('o ícone abre, fecha e abre de novo o calendário', () => {
    const icon = field().nextElementSibling!;
    act(() => button('Antes').focus());
    expect(isOpen()).toBe(false);

    for (const open of [true, false, true]) {
      clickWithMouse(icon);
      expect(isOpen()).toBe(open);
      expect(field()).toHaveFocus();
    }
  });

  it('as setas têm o nome do mês a que levam', () => {
    fireEvent.click(button('abril 2026'));
    expect(button('abril 2026')).not.toBe(button('maio 2026'));
    expect(button('março 2026')).toBeInTheDocument();
  });
});

describe('calendário numa janela', () => {
  beforeEach(() => vi.clearAllMocks());

  it('o segundo Escape fecha a janela', () => {
    places['dentro de uma janela']();
    act(() => field().focus());

    press('Escape');
    expect(onClose).not.toHaveBeenCalled();
    press('Escape');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('com o campo por último, o Tab no fim do calendário dá a volta', () => {
    render(
      <Modal isOpen onClose={onClose} preventClose>
        <button>Antes</button>
        <Picker />
      </Modal>,
    );
    act(() => field().focus());
    act(() => button('31').focus());

    press('Tab');
    expect(button('Antes')).toHaveFocus();
  });
});
