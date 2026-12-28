require('reflect-metadata');
const { test }=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {Module}=require('@nestjs/common');
const {NestFactory}=require('@nestjs/core');
const {PGlite}=require('@electric-sql/pglite');
const {DatabaseService}=require('../dist/database.service');
const {AuthController,AuthService,SessionGuard}=require('../dist/auth');
const {RecordsController,RecordsService}=require('../dist/records');
const {configure}=require('../dist/bootstrap');

test('NestJS HTTP + SQL PostgreSQL (PGlite), CRUD e autorização',async()=>{
  const pg=new PGlite();
  await pg.waitReady;
  await pg.exec(readFileSync('database/001_schema.sql','utf8'));
  await pg.exec(readFileSync('database/002_demo_data.sql','utf8'));
  const db={
    query:async(sql,args=[])=>pg.query(sql,args),
    transaction:async work=>pg.transaction(tx=>work({query:async(sql,args=[])=>tx.query(sql,args)})),
  };
  class TestModule {}
  Module({controllers:[AuthController,RecordsController],providers:[AuthService,RecordsService,SessionGuard,{provide:DatabaseService,useValue:db}]})(TestModule);
  const app=await NestFactory.create(TestModule,{logger:false});
  configure(app);
  await app.listen(0,'127.0.0.1');
  const base=await app.getUrl();
  let cookie='';
  async function req(path,method='GET',body,expected=200){
    const r=await fetch(base+'/api'+path,{method,headers:{'Content-Type':'application/json',Cookie:cookie},...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.equal(r.status,expected,path+': '+await r.clone().text());
    const next=r.headers.get('set-cookie');if(next)cookie=next.split(';')[0];
    return r.json();
  }
  try{
    await req('/clientes','GET',undefined,401);
    await req('/login','POST',{email:'admin@adminlab.com',senha:'errada'},401);
    const session=await req('/login','POST',{email:'admin@adminlab.com',senha:'demo123'});
    assert.equal(session.role,'admin');
    assert.equal((await req('/clientes')).length,5);
    const c=await req('/clientes','POST',{nome:'Cliente Teste',email:'teste@example.com',cidade:'Porto Alegre',status:'Ativo'},201);
    await req('/clientes','POST',{nome:'Outro',email:c.email,status:'Ativo'},409);
    await req('/clientes/'+c.id,'PUT',{...c,nome:'Alterado'});
    assert.equal((await req('/clientes/'+c.id)).nome,'Alterado');
    const p=await req('/produtos','POST',{nome:'Produto Teste',sku:'TEST',preco:50.5,estoque:3,status:'Ativo'},201);
    assert.equal(p.preco,50.5);
    await req('/produtos/'+p.id,'PUT',{...p,estoque:5});
    assert.equal((await req('/produtos/'+p.id)).estoque,5);
    await req('/produtos','POST',{nome:'Inválido',sku:'INV',preco:-2,estoque:3,status:'Ativo'},400);
    const perfil=await req('/perfis','POST',{nome:'Comercial',descricao:'Teste',permissoes:['clientes']},201);
    const u=await req('/usuarios','POST',{nome:'Novo usuário',email:'novo@example.com',perfil:perfil.id,status:'Ativo'},201);
    await req('/usuarios/'+u.id,'PUT',{...u,nome:'Novo atualizado'});
    await req('/perfis/'+perfil.id,'PUT',{...perfil,descricao:'Atualizado'});
    await req('/perfis/'+perfil.id,'DELETE',undefined,409);
    await req('/perfis/admin','DELETE',undefined,400);
    await req('/usuarios/'+u.id,'DELETE');await req('/perfis/'+perfil.id,'DELETE');
    await req('/produtos/'+p.id,'DELETE');await req('/clientes/'+c.id,'DELETE');
    await req('/clientes/'+c.id,'GET',undefined,404);
    assert.ok((await req('/dashboard')).logs.length>0);
    await req('/logout','POST');await req('/clientes','GET',undefined,401);
    await req('/login','POST',{email:'operador@adminlab.com',senha:'demo123'});
    await req('/usuarios','GET',undefined,403);
    await req('/perfis','GET',undefined,403);
    const dash=await req('/dashboard');assert.equal(dash.data.usuarios,undefined);
    await req('/clientes');await req('/logout','POST');
    assert.ok((await fetch(base+'/docs-json')).ok);
  } finally{await app.close();await pg.close()}
});
