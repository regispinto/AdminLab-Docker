CREATE TABLE perfis (
  id text PRIMARY KEY,
  nome varchar(120) NOT NULL,
  descricao text NOT NULL DEFAULT '',
  permissoes text[] NOT NULL DEFAULT '{}',
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX perfis_nome_unique ON perfis(lower(nome));

CREATE TABLE clientes (
  id text PRIMARY KEY,
  nome varchar(120) NOT NULL,
  email varchar(254) NOT NULL UNIQUE,
  telefone varchar(50) NOT NULL DEFAULT '',
  cidade varchar(120) NOT NULL DEFAULT '',
  status varchar(7) NOT NULL CHECK (status IN ('Ativo','Inativo')),
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE produtos (
  id text PRIMARY KEY,
  nome varchar(120) NOT NULL,
  sku varchar(80) NOT NULL UNIQUE,
  categoria varchar(120) NOT NULL DEFAULT '',
  preco numeric(12,2) NOT NULL CHECK(preco>=0),
  estoque integer NOT NULL CHECK(estoque>=0),
  status varchar(7) NOT NULL CHECK (status IN ('Ativo','Inativo')),
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE usuarios (
  id text PRIMARY KEY,
  nome varchar(120) NOT NULL,
  email varchar(254) NOT NULL UNIQUE,
  perfil text NOT NULL REFERENCES perfis(id) ON DELETE RESTRICT,
  status varchar(7) NOT NULL CHECK (status IN ('Ativo','Inativo')),
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sessoes (
  token_hash text PRIMARY KEY,
  usuario_id text NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  expira_em timestamptz NOT NULL
);
CREATE INDEX sessoes_expira_idx ON sessoes(expira_em);
CREATE TABLE atividade (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  action text NOT NULL,
  entity text NOT NULL,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
