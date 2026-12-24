-- As notificações passam a pertencer ao Usuario, para atender os três perfis. Nenhum dado é perdido.
ALTER TABLE "Notificacao" DROP CONSTRAINT "Notificacao_Cidadao_Usuario_id_fkey";
ALTER TABLE "Notificacao" RENAME COLUMN "Cidadao_Usuario_id" TO "Usuario_id";
ALTER INDEX "Notificacao_Cidadao_Usuario_id_lida_idx" RENAME TO "Notificacao_Usuario_id_lida_idx";
ALTER TABLE "Notificacao" ADD CONSTRAINT "Notificacao_Usuario_id_fkey" FOREIGN KEY ("Usuario_id") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
