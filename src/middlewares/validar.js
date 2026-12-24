import { ErroApp } from '../utils/erros.js';

// Valida uma parte da requisição (body, query ou params) com um esquema Zod.
export const validar = (esquema, origem = 'body') => (req, res, next) => {
  const resultado = esquema.safeParse(req[origem] ?? {});
  if (!resultado.success) {
    const campos = {};
    for (const { path, message } of resultado.error.issues) campos[path.join('.') || 'geral'] ??= message;
    throw new ErroApp(400, 'DADOS_INVALIDOS', 'Confira os campos destacados.', { campos });
  }
  req.dados = { ...req.dados, ...resultado.data };
  next();
};
