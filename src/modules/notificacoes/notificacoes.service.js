// Registra um aviso no sino do usuário. Recebe a transação da operação: ou os dois são gravados, ou nenhum.
// As mensagens não citam nomes de terceiros, para nada identificável sobrar após uma anonimização (RF012).
export const notificar = (tx, Usuario_id, titulo, mensagem) =>
  tx.notificacao.create({ data: { Usuario_id, titulo, mensagem } });
