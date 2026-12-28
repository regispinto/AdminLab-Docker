INSERT INTO perfis(id,nome,descricao,permissoes) VALUES
 ('admin','Administrador','Acesso completo ao sistema',ARRAY['clientes','produtos','usuarios','perfis']),
 ('operador','Operador','Gestão de clientes e produtos',ARRAY['clientes','produtos']);
INSERT INTO usuarios(id,nome,email,perfil,status) VALUES
 ('u1','Administrador Demo','admin@adminlab.com','admin','Ativo'),
 ('u2','Operador Demo','operador@adminlab.com','operador','Ativo');
INSERT INTO clientes(id,nome,email,telefone,cidade,status) VALUES
 ('c1','Mariana Costa','mariana@example.com','(51) 99999-0101','Porto Alegre','Ativo'),
 ('c2','Rafael Almeida','rafael@example.com','(51) 99999-0102','Canoas','Ativo'),
 ('c3','Camila Ribeiro','camila@example.com','(51) 99999-0103','Novo Hamburgo','Ativo'),
 ('c4','Lucas Martins','lucas@example.com','(51) 99999-0104','Gravataí','Inativo'),
 ('c5','Fernanda Lima','fernanda@example.com','(51) 99999-0105','São Leopoldo','Ativo');
INSERT INTO produtos(id,nome,sku,categoria,preco,estoque,status) VALUES
 ('p1','Notebook Latitude','NT-001','Eletrônicos',4299.90,12,'Ativo'),
 ('p2','Mouse sem fio','MS-002','Acessórios',129.90,28,'Ativo'),
 ('p3','Teclado mecânico','TC-003','Acessórios',349.90,7,'Ativo'),
 ('p4','Monitor 24 polegadas','MN-004','Eletrônicos',899.90,0,'Inativo');
