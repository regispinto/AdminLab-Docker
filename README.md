# AdminLab · Docker Edition

Versão local e independente do AdminLab original. Um laboratório de desenvolvimento web em português, com os mesmos módulos administrativos e backend **NestJS / TypeScript + PostgreSQL 17**. Não usa serviços cloud nem exige conta no ChatGPT para executar.

## Início rápido (Windows)

1. Instale e abra o Docker Desktop usando WSL 2 (containers Linux).
2. Extraia esta pasta, por exemplo em `C:\Projetos\AdminLab-Docker`.
3. Abra o PowerShell nessa pasta e execute:

```powershell
Copy-Item .env.example .env
notepad .env
docker compose config --quiet
docker compose up -d --build
docker compose ps
```

Escolha uma senha local para `DB_PASSWORD` no arquivo `.env` antes de iniciar. Não versione esse arquivo. Na primeira execução, as imagens e dependências serão baixadas; a API aplica as migrações e insere os dados fictícios automaticamente.

- WebApp: http://localhost:8080
- Swagger: http://localhost:8080/docs
- Status da API: http://localhost:8080/api/health
- API direta: http://localhost:3001/api/health
- PostgreSQL: localhost:5433 (usuário e senha do .env)

**Login demo:** admin@adminlab.com / demo123 ou operador@adminlab.com / demo123. Se alterar DEMO_PASSWORD em .env, informe o novo valor na tela de login. Use apenas dados fictícios.

O guia completo está em **docs/GUIA_WINDOWS.md**. Para parar temporariamente sem perder os dados: `docker compose stop`. Para iniciar novamente: `docker compose start`.

## Arquitetura

```text
Navegador (localhost:8080)
           |
           v
frontend: Nginx + React (porta 80)
           | /api/* e /docs*
           v
backend: NestJS / TypeScript (porta 3000)
           | pg (SQL parametrizado)
           v
banco: PostgreSQL 17 (porta 5432)
           |
           v
volume postgres_data
```

As portas externas são limitadas a 127.0.0.1. Dentro da rede Docker, o backend resolve `banco` pelo DNS de serviços; o Nginx resolve `backend`. O navegador usa a mesma origem e recebe cookie HttpOnly. Não é necessário instalar Node.js ou PostgreSQL no Windows para rodar os containers.

## Estrutura

```text
AdminLab-Docker/
  compose.yaml             # orquestração de serviços e volume
  .env.example             # configurações iniciais sem segredo real
  frontend/
    Dockerfile             # Vite build -> Nginx
    nginx.conf             # arquivos estáticos e proxy reverso
    src/
      main.tsx             # telas, componentes, forms, dashboard
      api.ts               # fetch, monitor HTTP
      style.css            # Tailwind + estilos
  backend/
    Dockerfile             # compila TypeScript -> Node.js
    src/
      main.ts              # inicializa NestJS
      bootstrap.ts         # cookie, prefixo API, Swagger, erros
      app.module.ts        # configuração dos controllers e services
      auth.ts              # login, sessões e guard de autorização
      records.ts           # controller REST, validação e SQL CRUD
      robo.ts              # consulta de imóveis para o robô
      database.service.ts  # pool de conexões, transações e migrações
    database/
      001_schema.sql       # tabelas relacionais e restrições
      002_demo_data.sql    # dados fictícios
      003_imoveis.sql      # imóveis e permissões
    test/api.test.cjs      # teste HTTP com PostgreSQL embutido PGlite
  docs/GUIA_WINDOWS.md      # passo a passo e troubleshooting
```

## Funcionalidades

- CRUD real (clientes, produtos, imóveis, usuários, perfis) com filtragem, busca, ordenação e paginação no frontend.
- PostgreSQL com tabelas, índices, restrições de unicidade, vínculo usuário/perfil, migrações e transações.
- Dashboard atualizado, histórico de operações e monitor HTTP real.
- Sessão persistida com token aleatório (somente hash no banco) e cookie HttpOnly, SameSite=Strict.
- A autorização é aplicada no NestJS consultando as permissões do perfil associado à sessão. Os cadastros dos dois usuários e perfis demo são protegidos.
- Swagger com exemplos de corpo de requisição. O módulo recebe entity = clientes, produtos, imoveis, usuarios, perfis.

**Login:** usuários com senha definida em **Usuários** entram com as permissões do seu perfil. Só administradores alteram usuários e perfis. Quando `DEMO_PASSWORD` está definida (padrão local), os dois e-mails demo também entram com essa senha e o Swagger fica disponível.

**Limitações:** sem MFA nem recuperação de senha por e-mail. Não cadastre dados reais no modo demonstração. Para uso real, siga **docs/PRODUCAO.md**.

## Atendimento com robô (opcional)

Chatwoot e um robô de menu que passa a conversa para uma pessoa. Consulte **docs/ATENDIMENTO.md**.

## Produção

HTTPS automático, backup diário e login real em um servidor Linux: **docs/PRODUCAO.md**.

## Testes automatizados

Para rodar fora do Docker (opcional; requer Node.js 22 atualizado):
```powershell
cd backend
npm ci
npm test
cd ../frontend
npm ci
npm run check
npm run build
```

O teste backend usa NestJS HTTP real e PGlite (motor PostgreSQL em WebAssembly) para exercitar SQL, CRUD, permissões e vínculos. Não substitui o teste integrado com o serviço PostgreSQL em Docker. Consulte o guia para a validação manual dos containers.
