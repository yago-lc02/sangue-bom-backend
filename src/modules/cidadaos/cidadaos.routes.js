import { Router } from 'express';
import { z } from 'zod';
import { autenticar, autorizar } from '../../middlewares/autenticacao.js';
import { validar } from '../../middlewares/validar.js';
import * as campos from '../../utils/campos.js';
import * as servico from './cidadaos.service.js';

const dadosEditaveis = {
  nome: campos.nome,
  email: campos.email,
  telefone: campos.telefone,
  peso: campos.peso,
  tipoSanguineo: campos.tipoSanguineo,
};

const esquemaCadastro = z.object({
  ...dadosEditaveis,
  cpf: campos.cpf,
  dataNascimento: campos.dataNascimento,
  generoBiologico: campos.generoBiologico,
  senha: campos.senhaNova,
  codigoIndicacao: z.string().trim().toUpperCase().max(50, 'Código inválido.').optional(),
  aceiteTermosLgpd: z.literal(true, { error: 'É necessário aceitar os Termos de Uso e a Política de Privacidade.' }),
  cienciaMenorIdade: z.boolean().default(false),
});

const esquemaPerfil = z.object({ ...dadosEditaveis, fotoUrl: campos.fotoUrl.optional() });

export const rotasCidadaos = Router();

// Única rota de autocadastro: o perfil é sempre CIDADAO, nunca lido da requisição.
rotasCidadaos.post('/', validar(esquemaCadastro), async (req, res) => {
  const resultado = await servico.cadastrar(req.dados);
  res.status(201).json({ mensagem: 'Cadastro realizado com sucesso. Faça login para continuar.', ...resultado });
});

rotasCidadaos.use(autenticar, autorizar('CIDADAO'));

rotasCidadaos.get('/perfil', async (req, res) => {
  res.json({ perfil: await servico.obterPerfil(req.usuario.id) });
});

rotasCidadaos.put('/perfil', validar(esquemaPerfil), async (req, res) => {
  const resultado = await servico.atualizarPerfil(req.usuario.id, req.dados);
  res.json({ mensagem: 'Dados atualizados com sucesso.', ...resultado });
});

rotasCidadaos.get('/painel', async (req, res) => {
  res.json(await servico.obterPainel(req.usuario.id));
});

rotasCidadaos.get('/indicacao', async (req, res) => {
  res.json(await servico.obterIndicacao(req.usuario.id));
});
