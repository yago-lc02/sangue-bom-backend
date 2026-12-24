# Guia de publicação

Para uma VPS com **Ubuntu 24.04**. Os comandos são digitados **no servidor**, como `root`. Troque `seudominio.com.br` e tudo que estiver em MAIÚSCULAS.

**Ensaio de 24/12/2026:** os passos 3 a 7 e 9 e a seção de atualização foram executados em um Ubuntu 24.04 separado, com HTTPS de teste. Os passos marcados com ⚠️ só podem ser testados na VPS real.

## 1. Contratar e apontar o domínio ⚠️

Contrate a VPS e o domínio. No painel do domínio, crie dois registros do tipo **A**, `@` e `www`, com o IP da VPS. A mudança pode levar algumas horas.

## 2. Proteger o servidor ⚠️

Configure o acesso por chave SSH no painel da VPS **antes** de ligar o firewall. Depois:

```bash
apt update && apt upgrade -y
timedatectl set-timezone America/Sao_Paulo
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw enable
```

## 3. Instalar os programas

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
apt install -y nodejs nginx postgresql git cron
```

## 4. Criar o banco

Gere uma senha com `openssl rand -hex 24` e use-a aqui e no passo 5:

```bash
sudo -u postgres psql -c "CREATE ROLE sanguebom LOGIN PASSWORD 'SENHA_DO_BANCO'"
sudo -u postgres psql -c "CREATE DATABASE sanguebom OWNER sanguebom"
```

## 5. Instalar a API

```bash
adduser --system --group --no-create-home sanguebom
mkdir -p /opt/sangue-bom && cd /opt/sangue-bom
git clone https://github.com/yago-lc02/sangue-bom-backend.git
git clone https://github.com/yago-lc02/sangue-bom-frontend.git
nano sangue-bom-backend/.env
```

Conteúdo do `.env` (gere o `JWT_SECRET` com `openssl rand -hex 48`):

```
NODE_ENV=production
HOST=127.0.0.1
PORT=3333
DATABASE_URL="postgresql://sanguebom:SENHA_DO_BANCO@127.0.0.1:5432/sanguebom?schema=public"
JWT_SECRET=SEGREDO_NOVO
FRONTEND_URL=https://seudominio.com.br
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=GMAIL_DO_PROJETO
SMTP_PASS=SENHA_DE_APP
EMAIL_REMETENTE="Sangue Bom <GMAIL_DO_PROJETO>"
```

```bash
cd /opt/sangue-bom/sangue-bom-backend
chown root:sanguebom .env && chmod 640 .env
npm ci && npx prisma generate
npm run banco:migrar
npm run admin:criar
cp implantacao/sangue-bom.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now sangue-bom
systemctl status sangue-bom
```

**Nunca** use `banco:seed` no servidor. Ele é bloqueado em produção, porque apaga tudo.

## 6. Gerar as telas

```bash
cd /opt/sangue-bom/sangue-bom-frontend
echo "VITE_API_URL=https://seudominio.com.br" > .env
npm ci && npm run build
mkdir -p /var/www/sangue-bom && cp -r dist/. /var/www/sangue-bom/
```

## 7. Ligar o Nginx

```bash
sed "s/seudominio.com.br/SEU_DOMINIO/g" /opt/sangue-bom/sangue-bom-backend/implantacao/nginx.conf > /etc/nginx/sites-available/sangue-bom
ln -s /etc/nginx/sites-available/sangue-bom /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
```

## 8. Ativar o HTTPS ⚠️

Só funciona depois que o domínio já aponta para a VPS. A renovação é automática.

```bash
apt install -y certbot python3-certbot-nginx
certbot --nginx -d seudominio.com.br -d www.seudominio.com.br --redirect
```

## 9. Ativar o backup diário

```bash
cp /opt/sangue-bom/sangue-bom-backend/implantacao/backup.sh /etc/cron.daily/sangue-bom-backup
chmod +x /etc/cron.daily/sangue-bom-backup
/etc/cron.daily/sangue-bom-backup && ls -l /var/backups/sangue-bom
```

Os arquivos ficam no próprio servidor. Baixe uma cópia de vez em quando: se a VPS for perdida, eles vão junto.

**Restaurar** (substitui os dados atuais pelos do arquivo):

```bash
systemctl stop sangue-bom
cd / && sudo -u postgres pg_restore --clean --if-exists -d sanguebom < /var/backups/sangue-bom/ARQUIVO.dump
systemctl start sangue-bom
```

## 10. Conferir pelo celular ⚠️

- [ ] `https://seudominio.com.br` abre com o cadeado
- [ ] O administrador entra e cadastra um enfermeiro
- [ ] Um doador se cadastra e agenda
- [ ] O código de recuperação chega no e-mail
- [ ] A câmera lê o QR Code
- [ ] Pontos, estoque e notificações mudam depois da coleta

## Atualizar o sistema depois de publicado

Teste no seu computador, envie ao GitHub e rode no servidor:

```bash
/etc/cron.daily/sangue-bom-backup
cd /opt/sangue-bom/sangue-bom-backend && git pull && npm ci && npx prisma generate && npm run banco:migrar && systemctl restart sangue-bom
cd /opt/sangue-bom/sangue-bom-frontend && git pull && npm ci && npm run build && cp -r dist/. /var/www/sangue-bom/
```

## Se algo der errado

| Sintoma | O que ver |
|---|---|
| Página "502 Bad Gateway" | A API parou: `journalctl -u sangue-bom -n 50` |
| Tela não abre | `nginx -t` e `/var/log/nginx/error.log` |
| "Não foi possível falar com o servidor" | `VITE_API_URL` e `FRONTEND_URL` precisam ter o endereço exato do site |
| E-mail não chega | `journalctl -u sangue-bom -n 50` mostra a resposta do Gmail |
