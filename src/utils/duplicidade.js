import { ErroApp } from './erros.js';

export function erroDuplicidade(campos) {
  const nomes = Object.keys(campos).map((c) => ({ email: 'E-mail', cpf: 'CPF', coren: 'Coren' })[c]);
  return new ErroApp(409, 'CADASTRO_DUPLICADO', `${nomes.join(' e ')} já cadastrado no sistema.`, { campos });
}

// Duas requisições simultâneas podem passar pela consulta prévia; a restrição UNIQUE do banco decide.
export function campoDuplicado(erro, campo) {
  return erro.code === 'P2002' && [erro.meta?.target].flat().some((alvo) => String(alvo).includes(campo));
}

export function traduzirDuplicidade(erro) {
  for (const campo of ['email', 'cpf', 'coren']) {
    if (campoDuplicado(erro, campo)) return erroDuplicidade({ [campo]: 'Já cadastrado no sistema.' });
  }
  return erro;
}
