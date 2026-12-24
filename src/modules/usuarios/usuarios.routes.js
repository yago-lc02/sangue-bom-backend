import { Router } from 'express';
import { z } from 'zod';
import { autenticar, autorizar } from '../../middlewares/autenticacao.js';
import { validar } from '../../middlewares/validar.js';
import * as campos from '../../utils/campos.js';
import * as servico from './usuarios.service.js';

// Quadros 19 e 21: Coren/cargo para Enfermeiro e departamento para Administrador.
const esquemaUsuario = (senhaProvisoria) => {
  const comuns = {
    nome: campos.nome, email: campos.email, senhaProvisoria, ativo: z.boolean().default(true),
  };
  return z.discriminatedUnion('perfil', [
    z.object({ ...comuns, perfil: z.literal('ENFERMEIRO'), coren: campos.coren, cargo: campos.cargo }),
    z.object({ ...comuns, perfil: z.literal('ADMINISTRADOR'), departamento: campos.departamento }),
  ], { error: 'Selecione o perfil Enfermeiro ou Administrador.' });
};

const senhaOpcional = z.union([z.literal('').transform(() => undefined), campos.senhaNova]).optional();

const esquemaLista = z.object({
  perfil: z.enum(['CIDADAO', 'ENFERMEIRO', 'ADMINISTRADOR']).optional(),
  busca: z.string().trim().max(100).optional(),
  pagina: z.coerce.number().int().min(1).max(100000).default(1),
  porPagina: z.coerce.number().int().min(1).max(50).default(10),
});

export const rotasUsuarios = Router();
rotasUsuarios.use(autenticar, autorizar('ADMINISTRADOR'));

rotasUsuarios.get('/', validar(esquemaLista, 'query'), async (req, res) => {
  res.json(await servico.listar(req.dados));
});

rotasUsuarios.get('/:id', validar(campos.id, 'params'), async (req, res) => {
  res.json({ usuario: await servico.obter(req.dados.id) });
});

rotasUsuarios.post('/', validar(esquemaUsuario(campos.senhaNova)), async (req, res) => {
  res.status(201).json({ mensagem: 'Usuário cadastrado com sucesso.', usuario: await servico.criar(req.dados, req.usuario.id) });
});

rotasUsuarios.put('/:id', validar(campos.id, 'params'), validar(esquemaUsuario(senhaOpcional)), async (req, res) => {
  const { id, ...dados } = req.dados;
  res.json({
    mensagem: 'Usuário atualizado com sucesso.',
    usuario: await servico.atualizar(id, dados, req.usuario.id),
  });
});
