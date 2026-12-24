// Erro previsto pela aplicação: vira resposta HTTP com mensagem em português.
export class ErroApp extends Error {
  constructor(status, codigo, mensagem, extras = {}) {
    super(mensagem);
    this.status = status;
    this.codigo = codigo;
    this.extras = extras; // ex.: { campos: { email: '...' } }
  }
}
