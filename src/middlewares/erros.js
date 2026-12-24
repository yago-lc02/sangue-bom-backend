import { ErroApp } from '../utils/erros.js';

export function rotaNaoEncontrada() {
  throw new ErroApp(404, 'ROTA_NAO_ENCONTRADA', 'Recurso não encontrado.');
}

// O Express identifica o tratador de erros pelos quatro parâmetros.
export function tratarErros(erro, req, res, next) {
  if (res.headersSent) return next(erro);

  if (erro instanceof ErroApp) {
    return res.status(erro.status).json({
      erro: { codigo: erro.codigo, mensagem: erro.message, ...erro.extras },
    });
  }
  if (erro.type === 'entity.parse.failed' || erro.type === 'entity.too.large') {
    return res.status(400).json({ erro: { codigo: 'DADOS_INVALIDOS', mensagem: 'Requisição inválida.' } });
  }
  console.error(erro);
  return res.status(500).json({
    erro: { codigo: 'ERRO_INTERNO', mensagem: 'Erro interno. Tente novamente em instantes.' },
  });
}
