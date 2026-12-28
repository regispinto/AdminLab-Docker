CREATE TABLE imoveis (
  id text PRIMARY KEY,
  nome varchar(120) NOT NULL,
  codigo varchar(12) NOT NULL UNIQUE CHECK (codigo ~ '^[A-Z]{2,5}-[0-9]{1,6}$'),
  preco numeric(12,2) NOT NULL CHECK(preco>=0),
  bairro varchar(120) NOT NULL,
  endereco varchar(200) NOT NULL DEFAULT '',
  status varchar(7) NOT NULL CHECK (status IN ('Ativo','Inativo')),
  criado_em timestamptz NOT NULL DEFAULT now()
);
UPDATE perfis SET permissoes=array_append(permissoes,'imoveis') WHERE id IN ('admin','operador');
INSERT INTO imoveis(id,nome,codigo,preco,bairro,endereco,status) VALUES
 ('i1','Apartamento 2 dormitórios','AP-101',420000,'Centro','Rua Fictícia, 100, ap. 301','Ativo'),
 ('i2','Casa 3 dormitórios com pátio','CA-205',780000,'Jardim Exemplo','Rua Modelo, 25','Ativo'),
 ('i3','Sala comercial 40 m²','SL-310',250000,'Centro','Avenida Teste, 500, sala 12','Inativo');
