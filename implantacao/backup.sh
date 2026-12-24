#!/bin/sh
# Backup diário do banco, guardando os últimos 14 dias.
# Copie para /etc/cron.daily/sangue-bom-backup (sem ".sh") e dê permissão de execução.
# Restaurar: sudo -u postgres pg_restore --clean --if-exists -d sanguebom < ARQUIVO
set -eu
umask 077
pasta=/var/backups/sangue-bom
arquivo="$pasta/sanguebom-$(date +%F).dump"
mkdir -p "$pasta"
cd /
# Só substitui o arquivo do dia se a cópia terminar sem erro.
runuser -u postgres -- pg_dump --format=custom sanguebom > "$arquivo.parcial"
mv "$arquivo.parcial" "$arquivo"
find "$pasta" -name 'sanguebom-*.dump' -mtime +14 -delete
