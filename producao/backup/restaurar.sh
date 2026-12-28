#!/bin/sh
# Uso: restaurar.sh adminlab|chatwoot ARQUIVO.dump
# Substitui o conteúdo atual do banco. Em caso de erro, nada é alterado.
set -eu
. /usr/local/bin/comum.sh
[ $# -eq 2 ] || { echo "Uso: restaurar.sh adminlab|chatwoot ARQUIVO.dump" >&2; exit 1; }
selecionar "$1"
case "$2" in "$1"-*.dump) ;; *) echo "O arquivo $2 não é um backup de $1." >&2; exit 1 ;; esac
"$PG/pg_restore" --clean --if-exists --single-transaction --exit-on-error -d "$PGDATABASE" "/backups/$2"
echo "Banco $1 restaurado de $2."
