import { useTranslation } from 'react-i18next';

import { Modal } from '../../../components/ui/Modal';
import { AuthSubmitButton } from '../../../components/ui/AuthSubmitButton';
import { useAuth } from '../../../contexts/AuthContext';
import { MIN_PASSWORD_LENGTH } from '../../../utils/passwordPolicy';
import { usePasswordChange } from './usePasswordChange';

/**
 * Portão da primeira senha.
 *
 * É a **primeira tela que todo aluno e toda bibliotecária veem por dentro do
 * sistema** — e era a mais descuidada das cinco: título genérico, uma tarja
 * amarela de aviso, três campos e um botão chapado. A tarja amarela é a
 * linguagem de erro; usá-la para receber alguém diz, no primeiro segundo, que
 * algo deu errado. Não deu: a conta está pronta.
 *
 * Agora é uma ficha como as outras superfícies de acesso — mesma etiqueta,
 * mesmo filete, mesmo botão com a luz que segue o ponteiro — com uma saudação,
 * o motivo em uma linha e a exigência de tamanho dita ANTES de a pessoa digitar,
 * em vez de só depois, num toast de erro.
 *
 * Nada de comportamento mudou: mesmos três campos, mesma validação, mesmo
 * `preventClose`, mesma chamada de serviço. O `Modal.Header` saiu porque com
 * `preventClose` ele já não renderizava botão nenhum — só um título solto acima
 * do corpo, que agora vive dentro da ficha.
 */
export function MandatoryPasswordChangeModal() {
  const { t } = useTranslation('auth');
  const { user, completePasswordChange } = useAuth();
  const { isLoading, handleSubmit, renderFields } = usePasswordChange(
    t('mandatory_change.toast.error.description'),
    completePasswordChange,
  );

  if (!user?.isInitialPassword) return null;

  return (
    <Modal isOpen={true} onClose={() => {}} preventClose={true} maxWidth="max-w-xl">
      {/* `rounded-lg` acompanha o raio da caixa do `Modal`: o corpo é o único
          filho e cobre a caixa inteira, então sem isso o branco do contêiner
          apareceria nos quatro cantos. */}
      <Modal.Body className="ficha-plana rounded-lg px-6 pb-8 pt-7 sm:px-9">
        <div className="flex items-baseline border-b border-paper-300 pb-3 dark:border-white/10">
          <span className="cota truncate text-[10px] uppercase text-paper-500 dark:text-ink-400">
            {t('mandatory_change.kicker')}
          </span>
        </div>

        <h2 className="mt-6 font-display text-[1.75rem] font-extrabold leading-[1.15] tracking-[-0.025em] text-paper-900 dark:text-ink-100 sm:text-[2rem]">
          {t('mandatory_change.headline')}
        </h2>
        <p className="mt-2.5 max-w-[52ch] text-[15px] leading-relaxed text-paper-600 dark:text-ink-400">
          {t('mandatory_change.notice')}
        </p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          {renderFields(
            // A exigência de tamanho dita antes, e não num toast depois da
            // tentativa. É texto: a validação continua sendo a mesma do envio.
            <p className="border-l-2 border-lumi-500 py-1 pl-3 font-mono text-[11px] leading-relaxed text-paper-600 dark:border-lumi-label dark:text-ink-400">
              {t('mandatory_change.hint', { min: MIN_PASSWORD_LENGTH })}
            </p>,
          )}

          <div className="pt-3">
            <AuthSubmitButton
              loading={isLoading}
              loadingLabel={t('mandatory_change.button.submitting')}
            >
              {t('mandatory_change.button.submit')}
            </AuthSubmitButton>
          </div>
        </form>
      </Modal.Body>
    </Modal>
  );
}
