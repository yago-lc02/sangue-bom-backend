-- CreateEnum
CREATE TYPE "TipoPerfil" AS ENUM ('CIDADAO', 'ENFERMEIRO', 'ADMINISTRADOR');

-- CreateEnum
CREATE TYPE "GeneroBiologico" AS ENUM ('MASCULINO', 'FEMININO');

-- CreateEnum
CREATE TYPE "TipoSanguineo" AS ENUM ('A_POSITIVO', 'A_NEGATIVO', 'B_POSITIVO', 'B_NEGATIVO', 'AB_POSITIVO', 'AB_NEGATIVO', 'O_POSITIVO', 'O_NEGATIVO', 'NAO_SEI');

-- CreateEnum
CREATE TYPE "RespostaTriagem" AS ENUM ('SIM', 'NAO', 'NAO_SEI');

-- CreateEnum
CREATE TYPE "StatusAgendamento" AS ENUM ('AGENDADO', 'CONCLUIDO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "NivelNecessidade" AS ENUM ('ESTAVEL', 'ALERTA', 'CRITICO');

-- CreateTable
CREATE TABLE "Usuario" (
    "id" SERIAL NOT NULL,
    "nome" VARCHAR(100) NOT NULL,
    "email" VARCHAR(100) NOT NULL,
    "senha" VARCHAR(100) NOT NULL,
    "perfil" "TipoPerfil" NOT NULL,
    "fotoUrl" VARCHAR(255),
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "dataCadastro" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aceiteTermosLgpd" BOOLEAN NOT NULL DEFAULT false,
    "dataAceite" TIMESTAMP(3),

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Autenticacao" (
    "Usuario_id" INTEGER NOT NULL,
    "email" VARCHAR(100) NOT NULL,
    "tokenRecuperacao" VARCHAR(255),
    "expiracaoToken" TIMESTAMP(3),

    CONSTRAINT "Autenticacao_pkey" PRIMARY KEY ("Usuario_id")
);

-- CreateTable
CREATE TABLE "Cidadao" (
    "Usuario_id" INTEGER NOT NULL,
    "cpf" VARCHAR(11) NOT NULL,
    "telefone" VARCHAR(20) NOT NULL,
    "dataNascimento" DATE NOT NULL,
    "peso" DOUBLE PRECISION NOT NULL,
    "generoBiologico" "GeneroBiologico" NOT NULL,
    "tipoSanguineo" "TipoSanguineo" NOT NULL,
    "pontosAcumulados" INTEGER NOT NULL DEFAULT 0,
    "aptoParaDoar" BOOLEAN NOT NULL DEFAULT true,
    "dataUltimaDoacao" DATE,
    "codigoIndicacao" VARCHAR(50),
    "Padrinho_id" INTEGER,
    "Ranking_id" INTEGER NOT NULL,

    CONSTRAINT "Cidadao_pkey" PRIMARY KEY ("Usuario_id")
);

-- CreateTable
CREATE TABLE "Enfermeiro" (
    "Usuario_id" INTEGER NOT NULL,
    "coren" VARCHAR(20) NOT NULL,
    "cargo" VARCHAR(100) NOT NULL,

    CONSTRAINT "Enfermeiro_pkey" PRIMARY KEY ("Usuario_id")
);

-- CreateTable
CREATE TABLE "Administrador" (
    "Usuario_id" INTEGER NOT NULL,
    "departamento" VARCHAR(100) NOT NULL,

    CONSTRAINT "Administrador_pkey" PRIMARY KEY ("Usuario_id")
);

-- CreateTable
CREATE TABLE "HorarioAtendimento" (
    "id" SERIAL NOT NULL,
    "dataHora" TIMESTAMP(3) NOT NULL,
    "vagasDisponiveis" INTEGER NOT NULL,
    "limiteMaximo" INTEGER NOT NULL,

    CONSTRAINT "HorarioAtendimento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Agendamento" (
    "id" SERIAL NOT NULL,
    "localAtendimento" VARCHAR(100) NOT NULL,
    "dataHora" TIMESTAMP(3) NOT NULL,
    "statusAgendamento" "StatusAgendamento" NOT NULL DEFAULT 'AGENDADO',
    "Cidadao_Usuario_id" INTEGER NOT NULL,
    "HorarioAtendimento_id" INTEGER NOT NULL,

    CONSTRAINT "Agendamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PreTriagem" (
    "id" SERIAL NOT NULL,
    "dataPreenchimento" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "jaDoouSangue" "RespostaTriagem" NOT NULL,
    "doadorMedula" "RespostaTriagem" NOT NULL,
    "diabetesNaoControlada" "RespostaTriagem" NOT NULL,
    "tatuagemPiercing12Meses" "RespostaTriagem" NOT NULL,
    "estaGravidaOuAmamentando" "RespostaTriagem" NOT NULL,
    "aptoTriagem" BOOLEAN NOT NULL,
    "Agendamento_id" INTEGER NOT NULL,

    CONSTRAINT "PreTriagem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QRCode" (
    "id" SERIAL NOT NULL,
    "dataExpedicao" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dataExpiracao" TIMESTAMP(3) NOT NULL,
    "codigo" VARCHAR(255) NOT NULL,
    "utilizado" BOOLEAN NOT NULL DEFAULT false,
    "Agendamento_id" INTEGER NOT NULL,
    "Enfermeiro_Usuario_id" INTEGER,

    CONSTRAINT "QRCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HistoricoDoacao" (
    "id" SERIAL NOT NULL,
    "dataColeta" TIMESTAMP(3) NOT NULL,
    "unidadeAtendimento" VARCHAR(100) NOT NULL,
    "tipoSanguineo" "TipoSanguineo" NOT NULL,
    "tipoDoacao" VARCHAR(100) NOT NULL,
    "volumeML" INTEGER NOT NULL,
    "statusDoacao" VARCHAR(100) NOT NULL DEFAULT 'CONFIRMADA',
    "pontosGanhos" INTEGER NOT NULL,
    "Cidadao_Usuario_id" INTEGER NOT NULL,

    CONSTRAINT "HistoricoDoacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Selo" (
    "id" SERIAL NOT NULL,
    "nomeSelo" VARCHAR(100) NOT NULL,
    "descricao" VARCHAR(255) NOT NULL,
    "criterioDoacoes" INTEGER NOT NULL,

    CONSTRAINT "Selo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cidadao_Selo" (
    "Cidadao_Usuario_id" INTEGER NOT NULL,
    "Selo_id" INTEGER NOT NULL,

    CONSTRAINT "Cidadao_Selo_pkey" PRIMARY KEY ("Cidadao_Usuario_id","Selo_id")
);

-- CreateTable
CREATE TABLE "Ranking" (
    "id" SERIAL NOT NULL,
    "periodo" VARCHAR(50) NOT NULL,
    "dataAtualizacao" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Ranking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EstoqueSanguineo" (
    "id" SERIAL NOT NULL,
    "tipoSanguineo" "TipoSanguineo" NOT NULL,
    "volumeLitros" DOUBLE PRECISION NOT NULL,
    "nivelNecessidade" "NivelNecessidade" NOT NULL,
    "dataAtualizacao" TIMESTAMP(3) NOT NULL,
    "Enfermeiro_Usuario_id" INTEGER NOT NULL,

    CONSTRAINT "EstoqueSanguineo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notificacao" (
    "id" SERIAL NOT NULL,
    "titulo" VARCHAR(100) NOT NULL,
    "mensagem" TEXT NOT NULL,
    "dataEnvio" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lida" BOOLEAN NOT NULL DEFAULT false,
    "Cidadao_Usuario_id" INTEGER NOT NULL,
    "EstoqueSanguineo_id" INTEGER,

    CONSTRAINT "Notificacao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_email_key" ON "Usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Cidadao_cpf_key" ON "Cidadao"("cpf");

-- CreateIndex
CREATE UNIQUE INDEX "Cidadao_codigoIndicacao_key" ON "Cidadao"("codigoIndicacao");

-- CreateIndex
CREATE INDEX "Cidadao_Padrinho_id_idx" ON "Cidadao"("Padrinho_id");

-- CreateIndex
CREATE INDEX "Cidadao_pontosAcumulados_idx" ON "Cidadao"("pontosAcumulados");

-- CreateIndex
CREATE UNIQUE INDEX "Enfermeiro_coren_key" ON "Enfermeiro"("coren");

-- CreateIndex
CREATE UNIQUE INDEX "HorarioAtendimento_dataHora_key" ON "HorarioAtendimento"("dataHora");

-- CreateIndex
CREATE INDEX "Agendamento_Cidadao_Usuario_id_statusAgendamento_idx" ON "Agendamento"("Cidadao_Usuario_id", "statusAgendamento");

-- CreateIndex
CREATE INDEX "Agendamento_HorarioAtendimento_id_idx" ON "Agendamento"("HorarioAtendimento_id");

-- CreateIndex
CREATE UNIQUE INDEX "PreTriagem_Agendamento_id_key" ON "PreTriagem"("Agendamento_id");

-- CreateIndex
CREATE UNIQUE INDEX "QRCode_codigo_key" ON "QRCode"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "QRCode_Agendamento_id_key" ON "QRCode"("Agendamento_id");

-- CreateIndex
CREATE INDEX "HistoricoDoacao_Cidadao_Usuario_id_dataColeta_idx" ON "HistoricoDoacao"("Cidadao_Usuario_id", "dataColeta");

-- CreateIndex
CREATE UNIQUE INDEX "Selo_nomeSelo_key" ON "Selo"("nomeSelo");

-- CreateIndex
CREATE UNIQUE INDEX "Ranking_periodo_key" ON "Ranking"("periodo");

-- CreateIndex
CREATE UNIQUE INDEX "EstoqueSanguineo_tipoSanguineo_key" ON "EstoqueSanguineo"("tipoSanguineo");

-- CreateIndex
CREATE INDEX "Notificacao_Cidadao_Usuario_id_lida_idx" ON "Notificacao"("Cidadao_Usuario_id", "lida");

-- AddForeignKey
ALTER TABLE "Autenticacao" ADD CONSTRAINT "Autenticacao_Usuario_id_fkey" FOREIGN KEY ("Usuario_id") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cidadao" ADD CONSTRAINT "Cidadao_Usuario_id_fkey" FOREIGN KEY ("Usuario_id") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cidadao" ADD CONSTRAINT "Cidadao_Padrinho_id_fkey" FOREIGN KEY ("Padrinho_id") REFERENCES "Cidadao"("Usuario_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cidadao" ADD CONSTRAINT "Cidadao_Ranking_id_fkey" FOREIGN KEY ("Ranking_id") REFERENCES "Ranking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enfermeiro" ADD CONSTRAINT "Enfermeiro_Usuario_id_fkey" FOREIGN KEY ("Usuario_id") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Administrador" ADD CONSTRAINT "Administrador_Usuario_id_fkey" FOREIGN KEY ("Usuario_id") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Agendamento" ADD CONSTRAINT "Agendamento_Cidadao_Usuario_id_fkey" FOREIGN KEY ("Cidadao_Usuario_id") REFERENCES "Cidadao"("Usuario_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Agendamento" ADD CONSTRAINT "Agendamento_HorarioAtendimento_id_fkey" FOREIGN KEY ("HorarioAtendimento_id") REFERENCES "HorarioAtendimento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PreTriagem" ADD CONSTRAINT "PreTriagem_Agendamento_id_fkey" FOREIGN KEY ("Agendamento_id") REFERENCES "Agendamento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QRCode" ADD CONSTRAINT "QRCode_Agendamento_id_fkey" FOREIGN KEY ("Agendamento_id") REFERENCES "Agendamento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QRCode" ADD CONSTRAINT "QRCode_Enfermeiro_Usuario_id_fkey" FOREIGN KEY ("Enfermeiro_Usuario_id") REFERENCES "Enfermeiro"("Usuario_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistoricoDoacao" ADD CONSTRAINT "HistoricoDoacao_Cidadao_Usuario_id_fkey" FOREIGN KEY ("Cidadao_Usuario_id") REFERENCES "Cidadao"("Usuario_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cidadao_Selo" ADD CONSTRAINT "Cidadao_Selo_Cidadao_Usuario_id_fkey" FOREIGN KEY ("Cidadao_Usuario_id") REFERENCES "Cidadao"("Usuario_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cidadao_Selo" ADD CONSTRAINT "Cidadao_Selo_Selo_id_fkey" FOREIGN KEY ("Selo_id") REFERENCES "Selo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstoqueSanguineo" ADD CONSTRAINT "EstoqueSanguineo_Enfermeiro_Usuario_id_fkey" FOREIGN KEY ("Enfermeiro_Usuario_id") REFERENCES "Enfermeiro"("Usuario_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notificacao" ADD CONSTRAINT "Notificacao_Cidadao_Usuario_id_fkey" FOREIGN KEY ("Cidadao_Usuario_id") REFERENCES "Cidadao"("Usuario_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notificacao" ADD CONSTRAINT "Notificacao_EstoqueSanguineo_id_fkey" FOREIGN KEY ("EstoqueSanguineo_id") REFERENCES "EstoqueSanguineo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Travas de integridade: nunca vender vaga inexistente nem devolver vaga a mais (RF007).
ALTER TABLE "HorarioAtendimento" ADD CONSTRAINT "HorarioAtendimento_vagas_check"
  CHECK ("vagasDisponiveis" >= 0 AND "vagasDisponiveis" <= "limiteMaximo");
ALTER TABLE "EstoqueSanguineo" ADD CONSTRAINT "EstoqueSanguineo_volume_check" CHECK ("volumeLitros" >= 0);
