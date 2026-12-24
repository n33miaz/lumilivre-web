import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { Modal } from '../../../components/ui/Modal';
import { Header } from '../../../layouts/components/Header';

vi.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: '1', email: 'user@test.com', role: 'ADMIN' },
    logout: vi.fn(),
  }),
}));
vi.mock('../../../contexts/ToastContext', () => ({
  useToast: () => ({ addToast: vi.fn() }),
}));
vi.mock('../../../layouts/components/NotificationsBell', () => ({
  NotificationsBell: () => null,
}));
vi.mock('../../../layouts/components/ThemeToggle', () => ({
  ThemeToggle: () => null,
}));

const tree = (isOpen: boolean) => (
  <MemoryRouter>
    <Header
      isSidebarExpanded={false}
      setSidebarExpanded={vi.fn()}
      isSidebarPinned={false}
    />
    <Modal isOpen={isOpen} onClose={vi.fn()}>
      <Modal.Header title="Janela" />
      <input aria-label="Nome" />
    </Modal>
  </MemoryRouter>
);

const shortcut = () =>
  fireEvent.keyDown(document.activeElement!, { key: 'k', ctrlKey: true });

describe('Header', () => {
  it('Ctrl+K leva à busca só quando não há janela aberta', () => {
    const { rerender } = render(tree(true));
    const name = screen.getByLabelText('Nome');
    act(() => name.focus());

    // `false`: o atalho do navegador também não tira o foco da janela.
    expect(shortcut()).toBe(false);
    expect(name).toHaveFocus();

    rerender(tree(false));
    shortcut();
    expect(screen.getByRole('searchbox')).toHaveFocus();
  });
});
