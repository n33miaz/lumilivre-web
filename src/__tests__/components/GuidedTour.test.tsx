import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GuidedTour } from '../../components/GuidedTour';

const auth = vi.hoisted(() => ({ role: 'ADMIN', completeTour: vi.fn() }));

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: '1',
      email: 'user@test.com',
      role: auth.role,
      token: 'jwt-token',
      guidedTourCompleted: false,
    },
    completeTour: auth.completeTour,
  }),
}));

/** Walks the whole tour and returns the text of each step by its title. */
const readTour = () => {
  render(<GuidedTour />);
  const steps = new Map<string, string>();
  for (;;) {
    const title = screen.getByRole('heading', { level: 3 });
    steps.set(
      title.textContent ?? '',
      title.nextElementSibling?.textContent ?? '',
    );
    const next = screen.queryByRole('button', { name: 'Próximo' });
    if (!next) return steps;
    fireEvent.click(next);
  }
};

const walkTour = () => [...readTour().keys()];

const STAFF_PAGES = /Início|Livros|Leitores|Empréstimos|Conteúdos/;
const ADMIN_SETTINGS = /tipo de biblioteca|versão do app|auditoria|usuários/;

describe('GuidedTour', () => {
  beforeEach(() => {
    auth.completeTour.mockClear();
  });

  it.each(['ADMIN', 'LIBRARIAN'])('shows the bell to %s', (role) => {
    auth.role = role;
    const titles = walkTour();
    expect(titles).toContain('Notificações');
    expect(titles).toHaveLength(6);
  });

  it('skips the bell for READER and still finishes', () => {
    auth.role = 'READER';
    const titles = walkTour();
    expect(titles).not.toContain('Notificações');
    expect(titles).toHaveLength(5);
    expect(screen.getByText('5 de 5')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Concluir' }));
    expect(auth.completeTour).toHaveBeenCalledTimes(1);
  });

  it.each(['ADMIN', 'LIBRARIAN'])('names the staff pages to %s', (role) => {
    auth.role = role;
    expect(readTour().get('Navegação')).toMatch(
      /Início, Livros, Leitores, Empréstimos/,
    );
  });

  it('does not name the staff pages to READER', () => {
    auth.role = 'READER';
    const text = readTour().get('Navegação');
    expect(text).toMatch(/menu lateral/);
    expect(text).not.toMatch(STAFF_PAGES);
  });

  it('presents the library settings to ADMIN', () => {
    auth.role = 'ADMIN';
    expect(readTour().get('Configurações')).toMatch(ADMIN_SETTINGS);
  });

  it.each(['LIBRARIAN', 'READER'])(
    'presents only the personal settings to %s',
    (role) => {
      auth.role = role;
      const text = readTour().get('Configurações');
      expect(text).toMatch(/idioma, tema/);
      expect(text).not.toMatch(ADMIN_SETTINGS);
    },
  );

  describe('keyboard', () => {
    const press = (key: string, shiftKey = false) =>
      fireEvent.keyDown(document.activeElement!, { key, shiftKey });
    const button = (name: string) => screen.getByRole('button', { name });
    let opener: HTMLButtonElement;

    beforeEach(() => {
      auth.role = 'ADMIN';
      opener = document.createElement('button');
      document.body.appendChild(opener);
      opener.focus();
    });

    afterEach(() => opener.remove());

    it('takes the focus, keeps it and gives it back', () => {
      render(<GuidedTour />);
      expect(screen.getByRole('dialog')).toHaveFocus();

      press('Tab', true);
      expect(button('Próximo')).toHaveFocus();
      press('Tab');
      expect(button('Pular')).toHaveFocus();

      fireEvent.click(button('Pular'));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(opener).toHaveFocus();
    });

    it('keeps the focus when the focused button leaves the step', () => {
      render(<GuidedTour />);
      press('ArrowRight');
      button('Voltar').focus();
      fireEvent.click(button('Voltar'));

      expect(screen.queryByRole('button', { name: 'Voltar' })).toBeNull();
      expect(screen.getByRole('dialog')).toHaveFocus();
    });

    it('walks with the arrows and leaves once with Escape', () => {
      render(<GuidedTour />);
      press('ArrowRight');
      expect(screen.getByText('2 de 6')).toBeInTheDocument();
      press('ArrowLeft');
      expect(screen.getByText('1 de 6')).toBeInTheDocument();

      press('Escape');
      expect(auth.completeTour).toHaveBeenCalledTimes(1);
      expect(opener).toHaveFocus();
    });
  });
});
