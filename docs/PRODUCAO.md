# Instalação em produção

Instala AdminLab, Chatwoot e robô em um servidor Linux, com HTTPS automático e backup diário.

```text
Internet --> Caddy (portas 80 e 443, HTTPS)
               |-- painel.suaempresa.com.br      --> AdminLab
               |-- atendimento.suaempresa.com.br --> Chatwoot <--> robô --> AdminLab
```

Só o Caddy fica acessível pela internet. Bancos, API e robô ficam na rede interna do Docker.

## 1. O que você precisa

- VPS com Ubuntu 24.04, 4 GB de memória ou mais (8 GB recomendado) e acesso root.
- Um domínio, com permissão para criar registros DNS.
- Uma conta de e-mail com SMTP, para o Chatwoot enviar convites aos atendentes.

## 2. Domínio

No painel do seu domínio, crie dois registros do tipo **A** apontando para o IP do servidor:

| Nome | Tipo | Valor |
|---|---|---|
| painel | A | IP do servidor |
| atendimento | A | IP do servidor |

Se o servidor não tiver IPv6 configurado, não crie registros AAAA. Confira no PowerShell; os dois devem mostrar o IP do servidor:

```powershell
nslookup painel.suaempresa.com.br
nslookup atendimento.suaempresa.com.br
```

Espere isso funcionar antes de continuar: sem o DNS correto, o certificado HTTPS não é emitido.

## 3. Preparar o servidor

Conecte-se pelo PowerShell com `ssh root@IP_DO_SERVIDOR` e execute:

```bash
apt update && apt upgrade -y
apt install -y ufw unattended-upgrades openssl
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp && ufw --force enable
curl -fsSL https://get.docker.com | sh
```

Se a hospedagem tiver um firewall próprio no painel, libere as portas 22, 80 e 443 nele também.

Prefira entrar por chave SSH em vez de senha. O painel da hospedagem costuma ter a opção de cadastrar a chave.

## 4. Enviar o projeto

No seu computador, com tudo já em commit (o pacote só inclui o que está no commit, e nunca o `.env`):

```powershell
git archive --format=tar.gz -o adminlab.tar.gz HEAD
scp adminlab.tar.gz root@IP_DO_SERVIDOR:/root/
```

No servidor:

```bash
mkdir -p /opt/adminlab && tar -xzf /root/adminlab.tar.gz -C /opt/adminlab
cd /opt/adminlab
```

## 5. Configurar

```bash
sh producao/gerar-env.sh painel.suaempresa.com.br atendimento.suaempresa.com.br voce@suaempresa.com.br
nano .env
```

O script gera todas as senhas. Em `nano`, preencha os campos `SMTP_` com os dados do seu e-mail e salve com Ctrl+O, Enter, Ctrl+X.

**Guarde uma cópia do `.env` em um gerenciador de senhas.** Ele contém as chaves do sistema e não entra no backup.

Revise também os textos e o horário em `robo/menu.json`.

## 6. Subir

```bash
docker compose up -d --build --wait
docker compose ps -a
```

`chatwoot-preparo` deve aparecer como `Exited (0)`; os demais, como `Up`.

- AdminLab: `https://painel...`, com `ADMIN_EMAIL` e `ADMIN_SENHA` do `.env`.
- Chatwoot: `https://atendimento...`, com `CHATWOOT_ADMIN_EMAIL` e `CHATWOOT_ADMIN_PASSWORD`.

Os cadastros começam vazios, sem os dados fictícios. No primeiro acesso, troque as duas senhas: no AdminLab, em **Usuários**; no Chatwoot, no seu perfil. As do `.env` só valem na primeira subida.

## 7. Usuários

- **AdminLab:** crie a pessoa em **Usuários** e defina uma senha de pelo menos 10 caracteres. O perfil define o que ela acessa.
- **Chatwoot:** convide os atendentes em **Configurações > Agentes**. O convite chega por e-mail, então o SMTP precisa estar configurado.

## 8. WhatsApp

1. No Chatwoot, crie uma caixa de entrada do WhatsApp com os dados do app da Meta. O Chatwoot mostra o endereço de webhook e o token para cadastrar na Meta.
2. Adicione os atendentes à caixa.
3. Na configuração de bot da caixa, selecione **Robô AdminLab**.
4. Mande uma mensagem de outro celular e confira se o robô responde.

## 9. Backup

Todos os dias às 3h são salvos em `/opt/adminlab/backups` os dois bancos e os anexos das conversas. Cópias com mais de 14 dias são apagadas. Para mudar, edite `HORA_BACKUP` e `DIAS_BACKUP` no `.env`.

```bash
docker compose exec backup backup.sh agora   # faz um backup imediato
docker compose logs backup                   # mostra o resultado dos últimos
```

`docker compose ps` mostra `backup` como `unhealthy` se passar mais de 26 horas sem um backup completo.

**Esses arquivos ficam no próprio servidor.** Copie-os regularmente para outro lugar, por exemplo no PowerShell:

```powershell
scp -r root@IP_DO_SERVIDOR:/opt/adminlab/backups C:\Backups\adminlab
```

Eles contêm dados pessoais de clientes: guarde em local protegido.

### Restaurar

Substitui os dados atuais pelos do arquivo. Faça um backup imediato antes.

```bash
ls backups
docker compose stop backend chatwoot chatwoot-tarefas robo
docker compose exec backup restaurar.sh adminlab adminlab-DATA.dump
docker compose exec backup restaurar.sh chatwoot chatwoot-DATA.dump
docker compose run --rm --no-deps -v ./backups:/b:ro chatwoot tar -xzf /b/arquivos-DATA.tar.gz -C /app/storage
docker compose up -d --wait
```

## 10. Atualizar

Faça um backup imediato, envie o novo pacote (passo 4) e execute:

```bash
tar -xzf /root/adminlab.tar.gz -C /opt/adminlab
cd /opt/adminlab && docker compose up -d --build --wait
```

O pacote sobrescreve `robo/menu.json`. Faça as mudanças do menu no seu computador, não no servidor.

## Problemas comuns

| Sintoma | O que verificar |
|---|---|
| Site não abre ou certificado inválido | DNS do passo 2, portas 80 e 443, `docker compose logs caddy` |
| Robô não responde | `docker compose logs robo chatwoot-tarefas`; bot selecionado na caixa |
| Robô sempre transfere ao receber um código | `docker compose logs robo`; `docker compose ps backend` |
| Convite não chega | Campos `SMTP_` no `.env`; depois, `docker compose up -d` |
| "Muitas tentativas" no login | Aguarde 15 minutos |

## Limites

- Tudo roda em um servidor só: se ele parar, o atendimento para.
- O AdminLab não tem recuperação de senha por e-mail nem segundo fator. Um administrador redefine a senha em **Usuários**.
- Se todos os administradores perderem a senha do AdminLab, será preciso redefini-la direto no banco.
