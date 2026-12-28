FROM alpine:3.22
# Um cliente por versão de servidor: AdminLab usa PostgreSQL 17 e Chatwoot, 16.
RUN apk add --no-cache postgresql16-client postgresql17-client tzdata
COPY comum.sh backup.sh restaurar.sh /usr/local/bin/
RUN chmod +x /usr/local/bin/*.sh
CMD ["backup.sh"]
