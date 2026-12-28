# Guia de execução no Windows — AdminLab Docker

## 1. Pré-requisitos

- Windows 11 (ou versão Windows compatível com Docker Desktop conforme documentação oficial).
- Virtualização habilitada no BIOS/UEFI; sistema 64 bits; 8 GB de RAM ou mais.
- WSL 2 atualizado (Docker Desktop recomenda WSL 2.1.5 ou superior).
- Docker Desktop com Compose V2; internet no primeiro build.
- Editor opcional: Visual Studio Code. Não é obrigatório ter Node.js, npm ou PostgreSQL instalados no Windows.

Fontes oficiais:
- https://docs.docker.com/desktop/setup/install/windows-install/
- https://docs.docker.com/desktop/features/wsl/
- https://docs.docker.com/compose/how-tos/startup-order/

### Instalar o WSL 2

Abra PowerShell como Administrador. Se o WSL ainda não estiver instalado:

```powershell
wsl --install
```

Reinicie o Windows se solicitado. Em seguida:

```powershell
wsl --update
wsl --version
wsl --status
```

Se o Docker não iniciar, confirme a virtualização e os requisitos oficiais da versão do Windows. A instalação pode exigir privilégios administrativos. Em ambiente corporativo, confirme as condições de licenciamento do Docker Desktop antes de usar.

### Instalar Docker Desktop

Baixe pelo link oficial acima. Abra Docker Desktop, selecione o engine baseado em WSL 2 (Settings > General, se visível), use containers Linux e espere o engine ficar ativo. No PowerShell normal:

```powershell
docker version
docker compose version
docker info
```

Se docker version mostrar somente Client e erro de conexão, o Docker Engine ainda não está disponível.

## 2. Extrair e configurar

Extraia o ZIP mantendo a pasta AdminLab-Docker. Exemplo:

```powershell
cd C:\Projetos\AdminLab-Docker
Get-ChildItem -Force
Copy-Item .env.example .env
notepad .env
```

Ajuste DB_PASSWORD para uma senha local de sua escolha antes da primeira inicialização. Mantenha .env fora do Git. A variável DEMO_PASSWORD vale para os dois usuários demo. Não use senha de outro sistema.

| Variável | Padrão | Finalidade |
|---|---|---|
| DB_NAME | adminlab | Nome do banco |
| DB_USER | adminlab | Usuário PostgreSQL |
| DB_PASSWORD | troque_esta_senha | Senha exemplo local; altere |
| DB_HOST_PORT | 5433 | Porta para acessar via Delphi ou cliente SQL |
| API_PORT | 3001 | Porta para acesso direto à API |
| WEB_PORT | 8080 | Porta da interface |
| DEMO_PASSWORD | demo123 | Senha dos 2 usuários de demonstração |

As portas internas permanecem 5432, 3000 e 80; a senha do banco já inicializado não é alterada simplesmente modificando o .env. Em caso de mudança de senha depois da criação do volume, altere também a senha do papel PostgreSQL de modo apropriado.

## 3. Subir três containers

No PowerShell, dentro da pasta do compose.yaml:

```powershell
docker compose config --quiet
docker compose up -d --build
docker compose ps
```

O comando up baixa imagens, compila frontend/backend e cria os três serviços. O banco possui healthcheck; o backend aguarda o banco e migra as tabelas antes de aceitar requisições. O frontend aguarda o backend saudável. O primeiro build pode levar alguns minutos.

Se preferir acompanhar a saída:
```powershell
docker compose logs -f backend
```
Ctrl+C encerra somente a visualização dos logs.

## 4. Acessar o sistema

Abra http://localhost:8080 no navegador.

| Perfil | E-mail | Senha padrão |
|---|---|---|
| Administrador | admin@adminlab.com | demo123 |
| Operador | operador@adminlab.com | demo123 |

A senha é a definida em DEMO_PASSWORD. O administrador pode gerenciar todos os cadastros; operador, clientes e produtos. Os novos usuários cadastrados não fazem login; é uma demonstração de CRUD de usuários. Os perfis demo são protegidos.

Em uma segunda aba, abra:
- http://localhost:8080/docs (Swagger/OpenAPI)
- http://localhost:8080/api/health (API)
- http://localhost:3001/docs (Swagger direto no backend; exige login nessa mesma origem para testes autenticados)

Use o Swagger servido na porta 8080 após logar no AdminLab para aproveitar o cookie de sessão de mesma origem.

## 5. Primeiro exercício — CRUD e monitoramento

1. Login como administrador; abra Clientes.
2. Clique em Novo cliente e preencha nome, e-mail fictício e status.
3. Salve; o frontend envia POST /api/clientes com JSON; NestJS valida e executa INSERT parametrizado.
4. Abra Monitor da API e selecione a chamada POST: status esperado 201, corpo e resposta JSON.
5. Edite o cliente, observe PUT (200) e exclua: DELETE (200).
6. Crie um produto com estoque e preço; tente um SKU repetido para ver o erro 409.
7. Crie um perfil e um usuário vinculado; tente excluir o perfil (o PostgreSQL rejeita o vínculo). Exclua o usuário do teste antes de remover o perfil.
8. Saia, entre como operador; no monitor, clique GET usuários. Deve receber HTTP 403.
9. Crie um cliente fictício, execute docker compose stop e docker compose start. Após atualizar a tela, o cliente deve continuar disponível devido ao volume. Exclua seu registro de teste pela interface quando desejar.

## 6. Testar a API no PowerShell

```powershell
Invoke-RestMethod http://localhost:8080/api/health

$login = @{
  email = "admin@adminlab.com"
  senha = "demo123"
} | ConvertTo-Json
Invoke-RestMethod -Uri http://localhost:8080/api/login -Method Post `
  -ContentType "application/json" -Body $login -SessionVariable Sessao

Invoke-RestMethod -Uri http://localhost:8080/api/clientes -WebSession $Sessao

$cliente = @{ nome = "Cliente Teste"; email = "teste@example.com"; status = "Ativo" } | ConvertTo-Json
$novo = Invoke-RestMethod -Uri http://localhost:8080/api/clientes -Method Post `
  -ContentType "application/json" -Body $cliente -WebSession $Sessao
$novo

Invoke-RestMethod -Method Delete -Uri "http://localhost:8080/api/clientes/$($novo.id)" -WebSession $Sessao
Invoke-RestMethod -Method Post -Uri http://localhost:8080/api/logout -WebSession $Sessao
```

Se alterar DEMO_PASSWORD, DB_HOST_PORT, WEB_PORT ou API_PORT, adapte os exemplos. Use e-mail fictício único se já existir teste@example.com.

## 7. Conexão ao banco via Delphi / ZeosLib / DBeaver

| Propriedade TZConnection | Valor |
|---|---|
| Protocol | postgresql |
| HostName | localhost |
| Port | 5433 |
| Database | adminlab |
| User | adminlab |
| Password | DB_PASSWORD do .env |

A versão do driver PostgreSQL/libpq deve ser compatível com o ambiente Delphi e com a autenticação do PostgreSQL 17. A API é o caminho esperado para alterações pelo WebApp; consultas SQL diretas são úteis para estudo. Alterações diretas contornam a validação e o histórico da API.

Consultas:

```sql
SELECT * FROM clientes ORDER BY nome;
SELECT nome, preco, estoque FROM produtos ORDER BY nome;
SELECT u.nome, u.email, p.nome AS perfil
FROM usuarios u
JOIN perfis p ON p.id = u.perfil
ORDER BY u.nome;
SELECT * FROM atividade ORDER BY id DESC;
SELECT * FROM schema_migrations;
```

Também é possível acessar o psql do próprio container (com os nomes padrão):
```powershell
docker compose exec banco psql -U adminlab -d adminlab
```
Digite \q para sair. Se usar outros DB_USER/DB_NAME, adapte o comando.

## 8. Entender o código em relação ao Delphi

| Delphi | AdminLab |
|---|---|
| TForm / OnClick | Componentes React / onClick e onSubmit |
| TEdit / TcxGrid | input / table |
| TdxMemData | useState |
| TRESTClient | fetch (src/api.ts) |
| TDataModule | Services NestJS |
| TZQuery | Pool do pg + query com parâmetros |
| StartTransaction / Commit / Rollback | DatabaseService.transaction |
| Controle de perfil | SessionGuard + autorização no service |

No VCL tradicional, o formulário frequentemente chama uma query diretamente; nesta arquitetura, a interface dispara HTTP, o controller encaminha ao service, e o service controla regras, transações e persistência. Consulte backend/src/records.ts e backend/src/database.service.ts.

Exemplo de fluxo:

```text
Clique em Salvar -> frontend/src/api.ts -> POST /api/clientes
 -> SessionGuard -> RecordsController -> RecordsService
 -> DatabaseService.transaction -> PostgreSQL
 -> JSON com registro -> React atualiza a tela
```

## 9. Editar o código-fonte

Abra a pasta no VS Code (opcional) e edite os arquivos.
Após alterar o frontend:
```powershell
docker compose up -d --build frontend
```
Após alterar backend:
```powershell
docker compose up -d --build backend frontend
```
O frontend é um build estático servido pelo Nginx; não há hot reload no Docker Compose principal. Para desenvolvimento com Vite, instale Node.js 22 atualizado no Windows, copie .env para o ambiente apropriado e verifique o proxy em frontend/vite.config.ts (já configurado para a porta 3001 por padrão). O fluxo principal recomendado é reconstruir os containers.

Para adicionar uma nova tabela ou coluna, crie uma nova migração SQL numerada em backend/database (por exemplo 003_nova_coluna.sql). Não modifique migrações já aplicadas. A API aplica novas migrações ao iniciar, registrando-as em schema_migrations.

## 10. Comandos úteis

```powershell
docker compose ps
docker compose logs -f frontend
docker compose logs --tail=100 backend
docker compose logs --tail=100 banco
docker compose stop
docker compose start
docker compose restart backend
docker compose down
docker volume ls
docker stats
```

stop preserva os containers e dados; down remove os containers e rede, mas **preserva o volume**. Para voltar após down, use docker compose up -d. Evite docker compose down -v: ele exclui o volume e os dados do PostgreSQL deste projeto.

### Backup demonstrativo

Com usuário e banco padrão:
```powershell
docker compose exec banco pg_dump -U adminlab -d adminlab -F c -f /tmp/adminlab.dump
docker compose cp banco:/tmp/adminlab.dump ./adminlab.dump
Get-Item ./adminlab.dump
```

Guarde o dump em local protegido e teste sua restauração em um banco separado. Imagens Docker não substituem backups do banco. Não coloque dumps no Git.

## 11. Problemas frequentes

| Sintoma | O que verificar |
|---|---|
| docker não é reconhecido | Reabra PowerShell após instalar Docker Desktop. |
| Engine não conecta | Abra Docker Desktop, aguarde inicialização; verifique WSL 2. |
| Port already allocated | Altere WEB_PORT, API_PORT ou DB_HOST_PORT em .env e execute docker compose up -d. |
| Backend unhealthy | docker compose logs --tail=100 backend e banco; confira senha do banco e migração. |
| Erro de inicialização após trocar DB_PASSWORD | O volume antigo mantém a senha original; altere a credencial no banco, não apague dados indiscriminadamente. |
| Login não funciona | Confira DEMO_PASSWORD e e-mails definidos. |
| Requisição 401 | Faça login. |
| Requisição 403 | Perfil não tem permissão. Teste administrador. |
| Mudança no código não aparece | Recompile com docker compose up -d --build e atualize a página. |

## 12. Limites desta versão

O projeto foi produzido para estudo local: credenciais demonstrativas e HTTP local, sem cadastro automático de credenciais, MFA ou HTTPS de produção. Os serviços escutam apenas em loopback no host. As chamadas CRUD e o banco são reais. Não exponha o ambiente diretamente publicamente.

Os testes automatizados validam a API NestJS e o SQL com PGlite (PostgreSQL em WebAssembly) e a compilação TypeScript/Vite. Execute docker compose up -d --build no Windows para validar o build dos containers e a comunicação com PostgreSQL real; o ambiente de criação não disponibilizava o Docker Engine.
