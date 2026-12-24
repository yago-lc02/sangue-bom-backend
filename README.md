# Sangue Bom - Back-end

API RESTful do projeto Sangue Bom (TFC II - Engenharia de Software, UniRV).
Node.js + Express + Prisma ORM + PostgreSQL.

## Como executar

Pré-requisitos: Node.js 22 ou superior e Docker Desktop aberto.

| Passo | Comando |
|---|---|
| 1. Instalar dependências | `npm install` |
| 2. Criar o `.env` | copie `.env.example` para `.env` e preencha `JWT_SECRET` (o próprio arquivo explica como) |
| 3. Subir o PostgreSQL (porta 5433) | `npm run banco:subir` |
| 4. Criar as tabelas | `npm run banco:migrar` |
| 5. Inserir dados de exemplo | `npm run banco:seed` |
| 6. Iniciar a API | `npm run dev` |

A API responde em `http://localhost:3333`. Teste rápido: `http://localhost:3333/api/saude`.

> **Atenção:** o passo 5 **apaga todos os dados** do banco antes de inserir os exemplos.

## Contas de demonstração

Todas são fictícias e usam a senha `SangueBom123`.

| Perfil | E-mail | Situação |
|---|---|---|
| Administrador | `admin@sanguebom.exemplo.com` | |
| Enfermeiro | `enfermeira@sanguebom.exemplo.com` | |
| Cidadão | `doador@sanguebom.exemplo.com` | 7 doações, 5 afilhados e agendamento ativo |
| Cidadão | `marina@sanguebom.exemplo.com` | 10 doações, apta a doar |
| Cidadão | `carlos@sanguebom.exemplo.com` | 9 doações, apto a doar |
| Cidadão | `pedro@sanguebom.exemplo.com` | nunca doou, tipo "Não sei", agendamento ativo |
| Cidadão | `larissa@sanguebom.exemplo.com` | doou há 15 dias (em carência) |
| Cidadão | `gustavo.limite@sanguebom.exemplo.com` | 4 doações em 12 meses (teto anual) |
| Cidadão | `sofia.16anos@sanguebom.exemplo.com` | menor de idade |
| Cidadão | `helena.48kg@sanguebom.exemplo.com` | abaixo do peso mínimo |
| Cidadão | `antonio.63anos@sanguebom.exemplo.com` | nunca doou e passou dos 60 anos |

Depois de uma doação confirmada, o doador entra em carência, como manda a RN002. Para testar de novo com a mesma conta:

```powershell
npm run demo:liberar -- doador@sanguebom.exemplo.com
```

O comando só recua as datas das doações daquele doador. Não funciona em produção.

## Ver os dados no banco

Com o banco no ar, abra o DBeaver e crie uma conexão **PostgreSQL**:

| Campo | Valor |
|---|---|
| Host | `127.0.0.1` |
| Porta | `5433` (não é a 5432) |
| Banco | `sanguebom` |
| Usuário e senha | os da `DATABASE_URL`, no arquivo `.env` |

As tabelas ficam em `sanguebom > Schemas > public > Tables`. Dados de acesso estão em `Usuario`, e os dados do doador, em `Cidadao` (`Cidadao.Usuario_id = Usuario.id`). O banco `sanguebom_teste` é só dos testes automatizados.

Evite editar por ali: o DBeaver não aplica as regras de negócio. As senhas aparecem como hash `bcrypt` e não podem ser lidas.

## Testes

`npm test` executa os testes automatizados em um banco separado (`sanguebom_teste`).

Para testar manualmente, use o arquivo `requisicoes.http` com a extensão **REST Client** do VS Code.

## Recuperação de senha

Sem `SMTP_HOST` no `.env`, o código de 6 dígitos **aparece no terminal da API**.
Para enviar e-mails de verdade, preencha as variáveis `SMTP_*`.

## Primeiro administrador

Com o banco vazio (servidor recém-instalado), crie o primeiro administrador direto no servidor:

```powershell
npm run admin:criar
```

O comando pergunta nome, e-mail, departamento e senha. Ele não altera cadastros existentes e se recusa a continuar se já houver um administrador ativo.

## Publicação com Nginx

O passo a passo completo está em [implantacao/PUBLICACAO.md](implantacao/PUBLICACAO.md). O modelo do Nginx está em [implantacao/nginx.conf](implantacao/nginx.conf). Telas e API usam o mesmo domínio: gere o front-end com `VITE_API_URL=https://seudominio.com.br` e use o mesmo endereço em `FRONTEND_URL`.

## Rotas disponíveis

| Método | Rota | Acesso | Requisito |
|---|---|---|---|
| POST | `/api/autenticacao/login` | Público | RF004 |
| GET | `/api/autenticacao/sessao` | Autenticado | RF004 |
| POST | `/api/autenticacao/recuperar-senha` | Público | RF004-A3 |
| POST | `/api/autenticacao/validar-codigo` | Público | RF004-A3 |
| POST | `/api/autenticacao/redefinir-senha` | Público | RF004-A3 |
| POST | `/api/cidadaos` | Público | RF001 |
| GET / PUT | `/api/cidadaos/perfil` | Cidadão | RF001 |
| GET / POST | `/api/usuarios` | Administrador | RF002, RF003 |
| GET / PUT | `/api/usuarios/:id` | Administrador | RF002, RF003 |
| GET | `/api/cidadaos/painel` | Cidadão | RF013 |
| GET | `/api/cidadaos/indicacao` | Cidadão | RF014 |
| GET | `/api/agendamentos/horarios?mes=AAAA-MM` | Cidadão | RF007 |
| GET | `/api/agendamentos/ativo` | Cidadão | RF007 |
| POST | `/api/agendamentos/verificar` | Cidadão | RF005 |
| POST | `/api/agendamentos` | Cidadão | RF006, RF007 |
| POST | `/api/agendamentos/:id/cancelar` | Cidadão | RF007-A4 |
| GET | `/api/ranking?periodo=MENSAL` (ou `ANUAL`, `GERAL`) | Cidadão | RF009 |
| GET | `/api/historico` | Cidadão | RF011 |
| GET | `/api/notificacoes` | Todos | RF001 a RF004, RF007, RF008, RF010 |
| POST | `/api/notificacoes/marcar-lidas` | Todos | RF010 |
| POST | `/api/coletas/identificar` | Enfermeiro | RF008 |
| POST | `/api/coletas` | Enfermeiro | RF008 |
| GET | `/api/coletas/recentes` | Enfermeiro | RF008 |
| GET | `/api/estoque` | Enfermeiro | RF010 |
| PUT | `/api/estoque/:tipoSanguineo` | Enfermeiro | RF010 |
| POST | `/api/estoque/:tipoSanguineo/alerta` | Enfermeiro | RF010 |
| GET | `/api/historico/anonimizados` | Enfermeiro, Administrador | RF012 |
| GET | `/api/orientacoes` | Cidadão | RF013 |
| POST | `/api/conta/excluir` | Autenticado | RF012 |
| GET | `/documentos/termo-autorizacao.pdf` | Público | RN012 |

Erros seguem o formato `{ "erro": { "codigo", "mensagem", "campos" } }`.
