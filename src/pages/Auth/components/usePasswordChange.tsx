import { useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { InputFloatingLabel } from '../../../components/ui/InputFloatingLabel';
import { useToast } from '../../../contexts/ToastContext';
import { changePassword } from '../../../services/authService';
import LockIcon from '../../../assets/icons/lock.svg?react';
import { getErrorMessage } from '../../../utils/errorHandler';
import { MIN_PASSWORD_LENGTH } from '../../../utils/passwordPolicy';

const EMPTY = { senhaAtual: '', novaSenha: '', confirmarSenha: '' };

/**
 * Campos e envio das duas janelas de troca de senha. A troca revoga o token que
 * fez a requisição: `onChanged` recebe o novo, e quem não o adotar é deslogado
 * na requisição seguinte.
 */
export function usePasswordChange(
  errorText: string,
  onChanged: (renewedToken: string | null) => void,
) {
  const { t } = useTranslation('auth');
  const { addToast } = useToast();
  const [values, setValues] = useState(EMPTY);
  const [isLoading, setIsLoading] = useState(false);

  const toast = (
    type: 'warning' | 'success' | 'error',
    key: string,
    description = t(`change_password.toast.${key}.description`, {
      min: MIN_PASSWORD_LENGTH,
    }),
  ) =>
    addToast({
      type,
      title: t(`change_password.toast.${key}.title`),
      description,
    });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const { senhaAtual, novaSenha, confirmarSenha } = values;
    if (novaSenha.length < MIN_PASSWORD_LENGTH) {
      toast('warning', 'too_short');
      return;
    }
    if (novaSenha !== confirmarSenha) {
      toast('warning', 'mismatch');
      return;
    }

    setIsLoading(true);
    try {
      const renewedToken = await changePassword('', senhaAtual, novaSenha);
      toast('success', 'success');
      setValues(EMPTY);
      onChanged(renewedToken);
    } catch (error) {
      console.error(error);
      toast('error', 'error', getErrorMessage(error, errorText));
    } finally {
      setIsLoading(false);
    }
  };

  const field = (id: keyof typeof EMPTY, label: string) => (
    <InputFloatingLabel
      id={id}
      label={label}
      type="password"
      value={values[id]}
      onChange={({ target }) =>
        setValues((current) => ({ ...current, [id]: target.value }))
      }
      icon={LockIcon}
      required
    />
  );

  const renderFields = (hint?: ReactNode) => (
    <>
      {field('senhaAtual', t('change_password.field.current'))}
      {field('novaSenha', t('change_password.field.new'))}
      {hint}
      {field('confirmarSenha', t('change_password.field.confirm'))}
    </>
  );

  return { isLoading, handleSubmit, renderFields };
}
