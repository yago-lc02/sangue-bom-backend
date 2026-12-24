import { createHash } from 'node:crypto';
import bcrypt from 'bcrypt';

const CUSTO = process.env.NODE_ENV === 'test' ? 4 : 12;

// Usado quando o e-mail não existe, para o tempo de resposta não revelar isso no login.
const HASH_FICTICIO = bcrypt.hashSync('conta-inexistente', CUSTO);

export const gerarHash = (texto) => bcrypt.hash(texto, CUSTO);
export const conferirHash = (texto, hash) => bcrypt.compare(texto, hash ?? HASH_FICTICIO);

// Vai dentro do JWT: ao trocar a senha a impressão muda e as sessões antigas caem.
export const impressaoSenha = (hash) => createHash('sha256').update(hash).digest('hex').slice(0, 16);
