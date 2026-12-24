/**
 * Classes de um painel que continua montado depois de fechar (listas de seleção
 * e calendário). `opacity-0` sozinho só o esconde da vista: os controles dele
 * seguiriam na ordem do Tab. `invisible` os tira de lá, e a transição de
 * `visibility` só o aplica no fim da animação de saída. Na abertura ela fica de
 * fora, para o painel poder receber o foco de imediato.
 */
export const popupVisibility = (isOpen: boolean) =>
  isOpen
    ? 'visible transition-[opacity,transform] opacity-100 pointer-events-auto'
    : 'invisible transition-[opacity,transform,visibility] opacity-0 pointer-events-none';
