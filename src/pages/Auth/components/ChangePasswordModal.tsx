import { useTranslation } from 'react-i18next';

import { Modal } from '../../../components/ui/Modal';
import { useAuth } from '../../../contexts/AuthContext';
import { Button } from '../../../components/ui/Button';
import { usePasswordChange } from './usePasswordChange';

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ChangePasswordModal({
  isOpen,
  onClose,
}: ChangePasswordModalProps) {
  const { t } = useTranslation('auth');
  const { adoptRenewedToken } = useAuth();
  const { isLoading, handleSubmit, renderFields } = usePasswordChange(
    t('change_password.toast.error.description'),
    (renewedToken) => {
      if (renewedToken) adoptRenewedToken(renewedToken);
      onClose();
    },
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} maxWidth="max-w-lg">
      <Modal.Header title={t('change_password.modal.title')} />

      <Modal.Body>
        {/* Mesma etiqueta das outras superfícies de acesso, sem a cota de Dewey
            que abria a linha (número misterioso, removido a pedido do dono). O
            `Modal.Header` fica porque é ele que carrega o botão de fechar. */}
        <div className="mb-8 flex items-baseline border-b border-paper-300 pb-3 dark:border-white/10">
          <span className="cota truncate text-[10px] uppercase text-paper-500 dark:text-ink-400">
            {t('change_password.kicker')}
          </span>
        </div>

        <form
          id="change-password-form"
          onSubmit={handleSubmit}
          className="space-y-5"
        >
          {renderFields()}
        </form>
      </Modal.Body>

      <Modal.Footer>
        <Button variant="ghost" onClick={onClose} disabled={isLoading}>
          {t('common:cancel')}
        </Button>
        <Button
          type="submit"
          form="change-password-form"
          isLoading={isLoading}
          loadingText={t('change_password.button.loading')}
        >
          {t('common:save')}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
