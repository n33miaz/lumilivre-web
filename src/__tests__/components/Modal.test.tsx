import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiWakingDialog } from '../../components/ApiWakingModal';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { CustomSelect } from '../../components/ui/CustomSelect';
import { Modal } from '../../components/ui/Modal';
import { SearchableSelect } from '../../components/ui/SearchableSelect';

const press = (key: string, shiftKey = false) =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key, shiftKey });

const button = (name: string) => screen.getByRole('button', { name });

describe('Modal', () => {
  let opener: HTMLButtonElement;

  beforeEach(() => {
    opener = document.createElement('button');
    opener.textContent = 'Abrir';
    document.body.appendChild(opener);
    opener.focus();
  });

  afterEach(() => opener.remove());

  describe('nome e papel', () => {
    it('anuncia-se como dialog com o nome do título', () => {
      render(
        <Modal isOpen onClose={vi.fn()}>
          <Modal.Header title="Novo livro" />
        </Modal>,
      );

      const dialog = screen.getByRole('dialog', { name: 'Novo livro' });
      expect(dialog).toHaveAttribute('aria-modal', 'true');
    });

    it('sem Modal.Header, usa o título que está no corpo', () => {
      render(
        <Modal isOpen onClose={vi.fn()} preventClose>
          <Modal.Body>
            <h2>Defina a senha</h2>
          </Modal.Body>
        </Modal>,
      );

      expect(
        screen.getByRole('dialog', { name: 'Defina a senha' }),
      ).toBeInTheDocument();
    });
  });

  describe('foco', () => {
    const tree = (isOpen: boolean) => (
      <Modal isOpen={isOpen} onClose={vi.fn()} preventClose>
        <Modal.Header title="Janela" />
        <button>Primeiro</button>
        <button>Meio</button>
        <button>Último</button>
        <button disabled>Desabilitado</button>
        <button tabIndex={-1}>Fora da ordem</button>
        <fieldset disabled>
          <input aria-label="Bloqueado" />
        </fieldset>
      </Modal>
    );

    it('entra ao abrir e volta para quem abriu ao fechar', () => {
      const { rerender } = render(tree(false));
      expect(opener).toHaveFocus();

      rerender(tree(true));
      expect(screen.getByRole('dialog')).toHaveFocus();

      rerender(tree(false));
      expect(opener).toHaveFocus();
    });

    it('volta para quem abriu quando a janela é desmontada aberta', () => {
      const { unmount } = render(tree(true));
      expect(opener).not.toHaveFocus();

      unmount();
      expect(opener).toHaveFocus();
    });

    it('não sai do campo quando a janela renderiza de novo', () => {
      const { rerender } = render(tree(true));
      button('Meio').focus();

      rerender(tree(true));
      expect(button('Meio')).toHaveFocus();
    });

    it('circula com Tab e com Shift+Tab', () => {
      render(tree(true));

      press('Tab');
      expect(button('Primeiro')).toHaveFocus();
      press('Tab', true);
      expect(button('Último')).toHaveFocus();
      press('Tab');
      expect(button('Primeiro')).toHaveFocus();
    });

    it('Shift+Tab logo ao abrir vai para o último', () => {
      render(tree(true));

      press('Tab', true);
      expect(button('Último')).toHaveFocus();
    });

    it('traz de volta o foco que ficou atrás da janela', () => {
      render(tree(true));
      opener.focus();

      press('Tab');
      expect(button('Primeiro')).toHaveFocus();
    });

    it('sem nada focável, o Tab fica na própria janela', () => {
      render(
        <Modal isOpen onClose={vi.fn()} preventClose>
          <Modal.Header title="Aguarde" />
        </Modal>,
      );
      const dialog = screen.getByRole('dialog');

      // `false` = o navegador não moverá o foco por conta própria.
      expect(press('Tab')).toBe(false);
      expect(dialog).toHaveFocus();
      expect(press('Tab', true)).toBe(false);
      expect(dialog).toHaveFocus();
    });
  });

  describe('Escape', () => {
    it('fecha a janela', () => {
      const onClose = vi.fn();
      render(
        <Modal isOpen onClose={onClose}>
          <Modal.Header title="Janela" />
        </Modal>,
      );

      press('Escape');
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('não fecha com preventClose', () => {
      const onClose = vi.fn();
      render(
        <Modal isOpen onClose={onClose} preventClose>
          <Modal.Header title="Janela" />
        </Modal>,
      );

      press('Escape');
      expect(screen.getByRole('dialog')).toHaveFocus();
      expect(onClose).not.toHaveBeenCalled();
    });

    it('com a tecla segurada, não segue fechando as janelas de baixo', () => {
      const onClose = vi.fn();
      render(
        <Modal isOpen onClose={onClose}>
          <Modal.Header title="Janela" />
        </Modal>,
      );

      fireEvent.keyDown(document, { key: 'Escape', repeat: true });
      expect(onClose).not.toHaveBeenCalled();
    });

    it('com uma lista aberta, fecha só a lista', () => {
      const onClose = vi.fn();
      render(
        <Modal isOpen onClose={onClose}>
          <CustomSelect
            value=""
            onChange={vi.fn()}
            options={[{ label: 'Um', value: '1' }]}
            ariaLabel="Opções"
          />
        </Modal>,
      );
      const select = button('Opções');
      select.focus();
      press('Enter');
      expect(select).toHaveAttribute('aria-expanded', 'true');

      press('Escape');
      expect(select).toHaveAttribute('aria-expanded', 'false');
      expect(onClose).not.toHaveBeenCalled();

      press('Escape');
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it('Tab na busca de uma lista segue do campo que a abriu', () => {
    render(
      <Modal isOpen onClose={vi.fn()} preventClose>
        <button>Antes</button>
        <SearchableSelect
          value=""
          onChange={vi.fn()}
          options={[{ label: 'Um', value: '1' }]}
          placeholder="Escolha"
        />
        <button>Depois</button>
      </Modal>,
    );
    const select = button('Escolha');
    const search = document.querySelector<HTMLInputElement>('input')!;

    select.focus();
    search.focus();
    press('Tab');
    expect(button('Depois')).toHaveFocus();

    select.focus();
    search.focus();
    press('Tab', true);
    expect(select).toHaveFocus();
  });

  it('o clique no fundo continua fechando, exceto com preventClose', () => {
    const onClose = vi.fn();
    const tree = (preventClose: boolean) => (
      <Modal isOpen onClose={onClose} preventClose={preventClose}>
        <Modal.Header title="Janela" />
      </Modal>
    );
    const { rerender, baseElement } = render(tree(true));
    const backdrop = baseElement.querySelector('.backdrop-blur-sm')!;

    fireEvent.click(backdrop);
    expect(onClose).not.toHaveBeenCalled();

    rerender(tree(false));
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  describe('duas janelas', () => {
    const closeForm = vi.fn();
    const closeConfirm = vi.fn();
    const tree = (form: boolean, confirm: boolean) => (
      <Modal isOpen={form} onClose={closeForm}>
        <Modal.Header title="Editar" />
        <button>Excluir</button>
        <ConfirmModal
          isOpen={confirm}
          title="Tem certeza?"
          message="Esta ação não tem volta."
          confirmText="Sim"
          onConfirm={vi.fn()}
          onCancel={closeConfirm}
        />
      </Modal>
    );

    beforeEach(() => vi.clearAllMocks());

    it('só a de cima responde, e o foco volta uma janela por vez', () => {
      const { rerender } = render(tree(true, false));
      button('Excluir').focus();
      rerender(tree(true, true));

      const confirm = screen.getByRole('dialog', { name: 'Tem certeza?' });
      expect(confirm).toHaveFocus();
      press('Tab', true);
      expect(button('Sim')).toHaveFocus();

      press('Escape');
      expect(closeConfirm).toHaveBeenCalledTimes(1);
      expect(closeForm).not.toHaveBeenCalled();

      rerender(tree(true, false));
      expect(button('Excluir')).toHaveFocus();
      press('Escape');
      expect(closeForm).toHaveBeenCalledTimes(1);
      expect(closeConfirm).toHaveBeenCalledTimes(1);

      rerender(tree(false, false));
      expect(opener).toHaveFocus();
    });

    it('fechadas juntas, devolvem o foco a quem abriu a primeira', () => {
      const { rerender } = render(tree(true, false));
      button('Excluir').focus();
      rerender(tree(true, true));

      rerender(tree(false, false));
      expect(opener).toHaveFocus();
    });

    it('a de baixo fechando antes não tira o foco da de cima', () => {
      const both = (form: boolean, waking: boolean) => (
        <>
          <Modal isOpen={form} onClose={closeForm}>
            <Modal.Header title="Editar" />
            <button>Salvar</button>
          </Modal>
          <ApiWakingDialog
            open={waking}
            isDown={false}
            elapsedMs={0}
            onClose={vi.fn()}
            onRetry={vi.fn()}
          />
        </>
      );
      const { rerender } = render(both(true, false));
      button('Salvar').focus();
      rerender(both(true, true));
      const waking = screen.getByRole('alertdialog');
      expect(waking).toHaveFocus();

      press('Escape');
      expect(closeForm).not.toHaveBeenCalled();

      act(() => rerender(both(false, true)));
      expect(waking).toHaveFocus();

      rerender(both(false, false));
      expect(opener).toHaveFocus();
    });
  });
});
