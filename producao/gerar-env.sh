#!/bin/sh
# Uso: sh producao/gerar-env.sh painel.empresa.com.br atendimento.empresa.com.br voce@empresa.com.br
set -eu
umask 077
[ $# -eq 3 ] || { echo "Uso: sh producao/gerar-env.sh DOMINIO_ADMINLAB DOMINIO_ATENDIMENTO SEU_EMAIL" >&2; exit 1; }
[ ! -e .env ] || { echo "O arquivo .env já existe; nada foi alterado." >&2; exit 1; }
case "$1$2" in *[!a-z0-9.-]*) echo "Informe só o domínio, em minúsculas e sem https://" >&2; exit 1 ;; esac
aleatorio() { openssl rand -hex "$1"; }
cat > .env <<FIM
COMPOSE_FILE=compose.yaml:compose.atendimento.yaml:compose.producao.yaml
DOMINIO_ADMINLAB=$1
DOMINIO_ATENDIMENTO=$2
EMAIL_CERTIFICADO=$3

# AdminLab. A senha do administrador vale só na primeira subida.
DB_NAME=adminlab
DB_USER=adminlab
DB_PASSWORD=$(aleatorio 24)
ADMIN_EMAIL=$3
ADMIN_SENHA=$(aleatorio 10)

# Chatwoot e robô. A senha do administrador vale só na primeira subida.
CHATWOOT_SECRET_KEY=$(aleatorio 64)
CHATWOOT_DB_PASSWORD=$(aleatorio 24)
CHATWOOT_ADMIN_EMAIL=$3
CHATWOOT_ADMIN_PASSWORD=Cw-$(aleatorio 8)-Z9
ROBO_TOKEN=$(aleatorio 24)
ROBO_SEGREDO=$(aleatorio 32)
ADMINLAB_ROBO_TOKEN=$(aleatorio 24)

# Backup diário
HORA_BACKUP=03:00
DIAS_BACKUP=14

# E-mail do Chatwoot (convite de atendentes e troca de senha)
SMTP_ADDRESS=
SMTP_PORT=587
SMTP_USERNAME=
SMTP_PASSWORD=
MAILER_SENDER_EMAIL=Atendimento <$3>
FIM
echo "Arquivo .env criado. Guarde uma cópia dele em um gerenciador de senhas."
