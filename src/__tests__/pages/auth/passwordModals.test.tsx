import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ChangePasswordModal } from '../../../pages/Auth/components/ChangePasswordModal';
import { MandatoryPasswordChangeModal } from '../../../pages/Auth/components/MandatoryPasswordChangeModal';
import { changePassword } from '../../../services/authService';

const { addToast, adopt, complete, onClose } = vi.hoisted(() => ({
  addToast: vi.fn(),
  adopt: vi.fn(),
  complete: vi.fn(),
  onClose: vi.fn(),
}));
vi.mock('../../../services/authService', () => ({ changePassword: vi.fn() }));
vi.mock('../../../contexts/ToastContext', () => ({
  useToast: () => ({ addToast }),
}));
vi.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { isInitialPassword: true },
    adoptRenewedToken: adopt,
    completePasswordChange: complete,
  }),
}));

const optional = <ChangePasswordModal isOpen onClose={onClose} />;
const failure = 'Erro ao alterar senha.';

describe.each([
  ['optional', optional, `${failure} Verifique sua senha atual.`, adopt, 1],
  ['mandatory', <MandatoryPasswordChangeModal />, failure, complete, 0],
])('%s password window', (_, modal, errorText, onToken, closes) => {
  beforeEach(() => vi.clearAllMocks());

  const submit = (next: string, confirmation = next) => {
    render(modal);
    const values = ['old-one', next, confirmation];
    ['Senha Atual', 'Nova Senha', 'Confirmar Nova Senha'].forEach((label, i) =>
      fireEvent.change(screen.getByLabelText(label), {
        target: { value: values[i] },
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: /^salvar$/i }));
  };
  const expectToast = (type: string, description: string) =>
    waitFor(() =>
      expect(addToast.mock.calls).toEqual([
        [expect.objectContaining({ type, description })],
      ]),
    );

  it.each([
    ['short', 'short', 'A nova senha deve ter no mínimo 6 caracteres.'],
    ['new-one', 'other-one', 'As novas senhas não conferem.'],
  ])('refuses %s confirmed as %s', async (next, confirmation, message) => {
    submit(next, confirmation);
    await expectToast('warning', message);
    expect(changePassword).not.toHaveBeenCalled();
  });

  it('keeps the session with the renewed token', async () => {
    vi.mocked(changePassword).mockResolvedValue('renewed');
    submit('new-one');
    await expectToast('success', 'Senha alterada com sucesso!');
    expect(changePassword).toHaveBeenCalledWith('', 'old-one', 'new-one');
    expect(onToken.mock.calls).toEqual([['renewed']]);
    expect(onClose).toHaveBeenCalledTimes(closes);
  });

  it('reports a failure and can only be closed when optional', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(changePassword).mockRejectedValue(null);
    submit('new-one');
    await expectToast('error', errorText);
    expect(onToken).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(closes);
  });
});
