import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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

/** Walks the whole tour and returns the title of each step. */
const walkTour = () => {
  render(<GuidedTour />);
  const titles: string[] = [];
  for (;;) {
    titles.push(screen.getByRole('heading', { level: 3 }).textContent ?? '');
    const next = screen.queryByRole('button', { name: 'Próximo' });
    if (!next) return titles;
    fireEvent.click(next);
  }
};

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
});
