#!/bin/sh
# Uso: backup.sh          repete todos os dias às HORA_BACKUP
#      backup.sh agora    faz um backup e termina
set -eu
umask 077
. /usr/local/bin/comum.sh
cd /backups

fazer() (
  set -e
  data=$(date +%Y-%m-%d_%H%M%S)
  rm -f ./*.parcial
  for banco in adminlab chatwoot; do
    selecionar "$banco"
    "$PG/pg_dump" -Fc -f "$banco-$data.dump.parcial"
    mv "$banco-$data.dump.parcial" "$banco-$data.dump"
  done
  tar -czf "arquivos-$data.tar.gz.parcial" -C /arquivos .
  mv "arquivos-$data.tar.gz.parcial" "arquivos-$data.tar.gz"
  touch .ultimo-sucesso
  # Só remove antigos depois de um backup completo.
  find . -maxdepth 1 -type f \( -name '*.dump' -o -name 'arquivos-*.tar.gz' \) -mtime "+$DIAS_BACKUP" -delete
  echo "Backup $data concluído."
)

# "fazer || ..." desligaria o set -e dentro da função; por isso o processo separado.
if [ "${1:-}" = agora ]; then fazer; exit; fi

trap 'exit 0' TERM
if [ -z "$(find . -maxdepth 1 -name .ultimo-sucesso -mmin -1440)" ]; then backup.sh agora || echo "FALHA no backup." >&2; fi
while true; do
  agora=$(date +%s)
  alvo=$(date -d "$(date +%Y-%m-%d) $HORA_BACKUP" +%s)
  [ "$alvo" -gt "$agora" ] || alvo=$((alvo + 86400))
  sleep $((alvo - agora)) & wait $!
  backup.sh agora || echo "FALHA no backup." >&2
done
