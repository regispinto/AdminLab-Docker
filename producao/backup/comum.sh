# Define a conexão e os programas do banco "adminlab" ou "chatwoot".
selecionar() {
  case "$1" in
    adminlab) export PGHOST=banco PGDATABASE="$DB_NAME" PGUSER="$DB_USER" PGPASSWORD="$DB_PASSWORD"; PG=/usr/libexec/postgresql17 ;;
    chatwoot) export PGHOST=chatwoot-banco PGDATABASE=chatwoot PGUSER=chatwoot PGPASSWORD="$CHATWOOT_DB_PASSWORD"; PG=/usr/libexec/postgresql16 ;;
    *) echo "Banco desconhecido: $1 (use adminlab ou chatwoot)" >&2; return 1 ;;
  esac
}
