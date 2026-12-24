import { z } from 'zod';
import { cpfValido, somenteDigitos } from './cpf.js';
import { diaValido } from './datas.js';

// Campos reutilizados nos formulários, com mensagens em português.

const texto = (rotulo, max) =>
  z.string({ error: `Informe ${rotulo}.` }).trim().min(1, `Informe ${rotulo}.`)
    .max(max, `Use no máximo ${max} caracteres.`);

export const nome = texto('o nome completo', 100)
  .refine((v) => v.split(/\s+/).length >= 2, 'Informe nome e sobrenome.');

export const cargo = texto('o cargo', 100);
export const departamento = texto('o departamento', 100);

export const email = z.string({ error: 'Informe o e-mail.' }).trim().toLowerCase()
  .max(100, 'Use no máximo 100 caracteres.')
  .pipe(z.email('Informe um e-mail válido.'));

export const senhaNova = z.string({ error: 'Informe a senha.' })
  .min(8, 'A senha deve ter no mínimo 8 caracteres.')
  .refine((v) => Buffer.byteLength(v) <= 72, 'A senha é longa demais.') // limite do bcrypt
  .refine((v) => /\p{L}/u.test(v) && /\d/.test(v), 'A senha deve ter letras e números.');

export const cpf = z.string({ error: 'Informe o CPF.' }).transform(somenteDigitos)
  .refine(cpfValido, 'Informe um CPF válido.');

export const telefone = z.string({ error: 'Informe o telefone.' }).transform(somenteDigitos)
  .refine((v) => /^\d{10,11}$/.test(v), 'Informe o telefone com DDD.');

export const dataNascimento = z.string({ error: 'Informe a data de nascimento.' })
  .refine(diaValido, 'Informe uma data de nascimento válida.');

export const peso = z.coerce.number({ error: 'Informe o peso em kg.' })
  .min(20, 'Informe um peso válido.').max(400, 'Informe um peso válido.');

export const generoBiologico = z.enum(['MASCULINO', 'FEMININO'], { error: 'Selecione o gênero biológico.' });

export const tipoSanguineo = z.enum(
  ['A_POSITIVO', 'A_NEGATIVO', 'B_POSITIVO', 'B_NEGATIVO', 'AB_POSITIVO', 'AB_NEGATIVO',
    'O_POSITIVO', 'O_NEGATIVO', 'NAO_SEI'],
  { error: 'Selecione o tipo sanguíneo.' },
);

export const fotoUrl = z.union([
  z.literal('').transform(() => null),
  z.null(),
  z.url({ protocol: /^https$/, error: 'Informe um endereço https válido.' }).max(255, 'Use no máximo 255 caracteres.'),
]);

const UFS = 'AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO';
const FORMATO_COREN = new RegExp(`^COREN[\\s-]*(${UFS})[\\s-]*(\\d[\\d.]*)$`);

// Aceita variações de digitação e guarda sempre como "Coren-GO 000.000".
export const coren = z.string({ error: 'Informe o Coren.' }).trim().transform((valor, ctx) => {
  const partes = valor.toUpperCase().match(FORMATO_COREN);
  const numero = partes?.[2].replace(/\./g, '');
  if (!numero || numero.length < 4 || numero.length > 7) {
    ctx.addIssue({ code: 'custom', message: 'Informe o Coren no formato Coren-GO 000.000.' });
    return z.NEVER;
  }
  return `Coren-${partes[1]} ${numero.replace(/\B(?=(\d{3})+$)/g, '.')}`;
});

export const id = z.object({ id: z.coerce.number().int().positive().max(2147483647) });
