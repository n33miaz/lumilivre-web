import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CustomSelect } from '../../../components/ui/CustomSelect';
import { Modal } from '../../../components/ui/Modal';
import { SearchableSelect } from '../../../components/ui/SearchableSelect';

const press = (key: string, shiftKey = false) =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key, shiftKey });

const button = (name: string) => screen.getByRole('button', { name });
const trigger = () =>
  document.querySelector<HTMLButtonElement>('[aria-haspopup="listbox"]')!;
const list = () =>
  document.querySelector<HTMLElement>('[id^="dropdown-portal-"]')!;
const search = () => screen.getByPlaceholderText('Buscar');

/** O que o Tab alcança na página inteira, na ordem do DOM. */
const tabOrder = () =>
  [...document.querySelectorAll<HTMLElement>('button, input')].filter(
    (element) =>
      element.tabIndex >= 0 &&
      getComputedStyle(element).visibility !== 'hidden',
  );

const options = [
  { label: 'Um', value: '1' },
  { label: 'Dois', value: '2' },
];
const onChange = vi.fn();
const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());

function Form({
  Select,
  initial,
  disabled,
}: {
  Select: typeof CustomSelect | typeof SearchableSelect;
  initial: string;
  disabled?: boolean;
}) {
  const [value, setValue] = useState(initial);
  return (
    <form onSubmit={onSubmit}>
      <button type="button">Antes</button>
      <Select
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange(next);
        }}
        options={options}
        placeholder="Escolha"
        disabled={disabled}
      />
      <button type="button">Depois</button>
    </form>
  );
}

// O jsdom não carrega o Tailwind; basta a classe que tira a lista do Tab.
const style = document.createElement('style');
style.textContent = '.invisible { visibility: hidden }';

beforeEach(() => {
  vi.clearAllMocks();
  document.head.append(style);
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => style.remove());

describe.each([
  ['CustomSelect', CustomSelect],
  ['SearchableSelect', SearchableSelect],
])('lista do %s', (_, Select) => {
  it('fechada, fica fora da ordem do Tab', () => {
    render(<Form Select={Select} initial="" />);

    expect(tabOrder()).toEqual([button('Antes'), trigger(), button('Depois')]);
  });

  it('aberta, volta a ficar à vista e as setas escolhem a opção', () => {
    render(<Form Select={Select} initial="" />);
    act(() => trigger().focus());
    press('Enter');

    expect(list()).toBeVisible();
    press('ArrowDown');
    press('Enter');
    expect(onChange).toHaveBeenCalledExactlyOnceWith('2');
    expect(list()).not.toBeVisible();
    expect(trigger()).toHaveFocus();
  });
});

describe('SearchableSelect: o foco quando a lista fecha', () => {
  beforeEach(() => {
    render(<Form Select={SearchableSelect} initial="" />);
    fireEvent.click(trigger());
    act(() => search().focus());
  });

  it('Escape devolve o foco ao campo', () => {
    press('Escape');
    expect(trigger()).toHaveFocus();
    expect(list()).not.toBeVisible();
  });

  it('escolher com o mouse devolve o foco ao campo', () => {
    fireEvent.click(button('Um'));
    expect(trigger()).toHaveFocus();
  });

  it('Tab segue a partir do campo', () => {
    // `true` = o navegador ainda move o foco, agora a partir do campo.
    expect(press('Tab')).toBe(true);
    expect(trigger()).toHaveFocus();
    expect(list()).not.toBeVisible();
  });

  it('Shift+Tab volta para o campo', () => {
    expect(press('Tab', true)).toBe(false);
    expect(trigger()).toHaveFocus();
    expect(list()).not.toBeVisible();
  });
});

describe('SearchableSelect: limpar seleção', () => {
  const clear = () => screen.queryByRole('button', { name: 'Limpar seleção' });

  it('com valor, o Tab chega ao botão logo depois do campo', () => {
    render(<Form Select={SearchableSelect} initial="1" />);

    expect(clear()?.tagName).toBe('BUTTON');
    expect(clear()?.parentElement?.closest('button')).toBeNull();
    expect(tabOrder()).toEqual([
      button('Antes'),
      trigger(),
      clear(),
      button('Depois'),
    ]);
  });

  it('sem valor ou desativado, não há botão', () => {
    const { unmount } = render(<Form Select={SearchableSelect} initial="" />);
    expect(clear()).toBeNull();
    unmount();

    render(<Form Select={SearchableSelect} initial="1" disabled />);
    expect(clear()).toBeNull();
  });

  it('limpa, devolve o foco ao campo e não envia o formulário', () => {
    render(<Form Select={SearchableSelect} initial="1" />);
    act(() => clear()!.focus());
    expect(clear()).toHaveFocus();
    // O navegador traduz Enter e espaço num botão em clique.
    fireEvent.click(document.activeElement!);

    expect(onChange).toHaveBeenCalledExactlyOnceWith('');
    expect(clear()).toBeNull();
    expect(trigger()).toHaveFocus();
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('numa janela, o Tab dado na busca segue para limpar', () => {
    render(
      <Modal isOpen onClose={vi.fn()} preventClose>
        <Form Select={SearchableSelect} initial="1" />
      </Modal>,
    );
    fireEvent.click(trigger());
    act(() => search().focus());

    // O Tab parte do campo: o próximo na ordem do DOM é o botão de limpar.
    expect(press('Tab')).toBe(true);
    expect(trigger()).toHaveFocus();
    const order = tabOrder();
    expect(order[order.indexOf(trigger()) + 1]).toBe(clear());
  });
});
