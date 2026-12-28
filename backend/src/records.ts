import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, Injectable, NotFoundException, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiParam, ApiTags } from '@nestjs/swagger';
import { randomUUID } from 'node:crypto';
import { DatabaseService, Db } from './database.service';
import { AuthRequest, COOKIE, Session, SessionGuard } from './auth';
import { gerarHash } from './senha';

export const FIELDS = {
  clientes: ['nome','email','telefone','cidade','status'],
  produtos: ['nome','sku','categoria','preco','estoque','status'],
  imoveis: ['nome','codigo','preco','bairro','endereco','status'],
  usuarios: ['nome','email','perfil','status'],
  perfis: ['nome','descricao','permissoes'],
} as const;
export type Entity = keyof typeof FIELDS;
type Row = { id: string; nome: string; [key: string]: any };
const entities = Object.keys(FIELDS) as Entity[];
const protectedIds = { perfis:['admin','operador'], usuarios:['u1','u2'] };
function ensureEntity(value: string): Entity {
  if (!Object.hasOwn(FIELDS,value)) throw new NotFoundException('Módulo não encontrado.');
  return value as Entity;
}
function authorize(session: Session,e: Entity) {
  if (!session.permissoes.includes(e)) throw new ForbiddenException('Acesso negado pelo backend.');
}
function authorizeWrite(session: Session,e: Entity) {
  authorize(session,e);
  // Quem altera usuários ou perfis pode conceder acesso a si mesmo.
  if ((e==='usuarios'||e==='perfis')&&session.role!=='admin') throw new ForbiddenException('Somente administradores podem alterar usuários e perfis.');
}
function guardProtected(e: Entity,id: string) {
  if ((e==='perfis'||e==='usuarios') && protectedIds[e].includes(id)) throw new BadRequestException('Registro demonstrativo protegido.');
}
function text(v:unknown,max:number,label:string,required=false) {
  if (v!==undefined && v!==null && typeof v!=='string') throw new BadRequestException(label+' inválido.');
  const s=typeof v==='string'?v.trim():'';
  if ((required&&!s)||s.length>max) throw new BadRequestException('Informe '+label+' válido.');
  return s;
}
function validate(e: Entity,input:unknown): Record<string,unknown> {
  if (!input || typeof input!=='object' || Array.isArray(input)) throw new BadRequestException('Dados inválidos.');
  const v=input as Record<string,unknown>;
  const nome=text(v.nome,120,'nome',true);
  if(e==='perfis') {
    if (!Array.isArray(v.permissoes)||v.permissoes.some(p=>typeof p!=='string'||!entities.includes(p as Entity))) throw new BadRequestException('Permissões inválidas.');
    return {nome,descricao:text(v.descricao,500,'descrição'),permissoes:[...new Set(v.permissoes)]};
  }
  const status=text(v.status,7,'status',true);
  if(!['Ativo','Inativo'].includes(status)) throw new BadRequestException('Status inválido.');
  if(e==='clientes'||e==='usuarios') {
    const email=text(v.email,254,'e-mail',true).toLowerCase();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestException('Informe um e-mail válido.');
    if(e==='clientes') return {nome,email,telefone:text(v.telefone,50,'telefone'),cidade:text(v.cidade,120,'cidade'),status};
    return {nome,email,perfil:text(v.perfil,120,'perfil',true),status};
  }
  const validNumber=(x:unknown)=> (typeof x==='number'||(typeof x==='string'&&x.trim()!==''))&&Number.isFinite(Number(x));
  const preco=Number(v.preco),estoque=Number(v.estoque);
  const precoValido=validNumber(v.preco)&&preco>=0&&preco<=9999999999.99;
  if(e==='imoveis') {
    const codigo=text(v.codigo,12,'código',true).toUpperCase();
    if(!/^[A-Z]{2,5}-[0-9]{1,6}$/.test(codigo)) throw new BadRequestException('Informe o código no formato AP-101.');
    if(!precoValido) throw new BadRequestException('Informe um valor válido e não negativo.');
    return {nome,codigo,preco,bairro:text(v.bairro,120,'bairro',true),endereco:text(v.endereco,200,'endereço'),status};
  }
  if(!precoValido||!validNumber(v.estoque)||estoque<0||estoque>2147483647||!Number.isInteger(estoque)) throw new BadRequestException('Preço e estoque devem ser números válidos e não negativos.');
  return {nome,sku:text(v.sku,80,'SKU',true),categoria:text(v.categoria,120,'categoria'),preco,estoque,status};
}
function serialize(e:Entity,row:Row) {
  const {criado_em,senha_hash,...rest}=row;
  if(e==='usuarios') return {...rest,acesso:Boolean(senha_hash)};
  return e==='produtos'||e==='imoveis'?{...rest,preco:Number(rest.preco)}:rest;
}
function dbError(error:unknown): never {
  const code=(error as {code?:string})?.code;
  if(code==='23505') throw new ConflictException('Já existe um registro com esse e-mail, SKU, código ou nome.');
  if(code==='23503') throw new ConflictException('O perfil não existe ou está associado a usuários.');
  throw error;
}

@Injectable()
export class RecordsService {
  constructor(private readonly db:DatabaseService) {}
  async list(session:Session,entity:string) {
    const e=ensureEntity(entity);authorize(session,e);
    return (await this.db.query<Row>('SELECT * FROM '+e+' ORDER BY criado_em DESC,id')).rows.map(r=>serialize(e,r));
  }
  async get(session:Session,entity:string,id:string) {
    const e=ensureEntity(entity);authorize(session,e);
    const r=(await this.db.query<Row>('SELECT * FROM '+e+' WHERE id=$1',[id])).rows[0];
    if(!r) throw new NotFoundException('Registro não encontrado.');
    return serialize(e,r);
  }
  async save(session:Session,entity:string,body:unknown,id?:string) {
    const e=ensureEntity(entity);authorizeWrite(session,e);
    if(id)guardProtected(e,id);
    const data=validate(e,body);
    const senha=e==='usuarios'?(body as Record<string,unknown>).senha:undefined;
    if(senha&&(typeof senha!=='string'||senha.length<10||senha.length>200)) throw new BadRequestException('A senha deve ter de 10 a 200 caracteres.');
    if(e==='usuarios'&&id===session.id&&(data.perfil!==session.role||data.status!=='Ativo')) throw new BadRequestException('Você não pode desativar nem trocar o perfil da própria conta.');
    const senhaHash=senha?await gerarHash(senha as string):null;
    const fields=FIELDS[e] as readonly string[];
    const key=id||randomUUID();
    try {
      return await this.db.transaction(async (db:Db)=>{
        // Nomes de tabela/coluna vêm exclusivamente da lista FIELDS.
        // Todos os valores externos chegam ao PostgreSQL por parâmetros.
        const values=[key,...fields.map(k=>data[k])];
        const query=id
          ? 'UPDATE '+e+' SET '+fields.map((f,i)=>f+'=$'+(i+2)).join(',')+' WHERE id=$1 RETURNING *'
          : 'INSERT INTO '+e+' (id,'+fields.join(',')+') VALUES ('+values.map((_,i)=>'$'+(i+1)).join(',')+') RETURNING *';
        const row=(await db.query<Row>(query,values)).rows[0];
        if(!row)throw new NotFoundException('Registro não encontrado.');
        if(senhaHash) {
          await db.query('UPDATE usuarios SET senha_hash=$2 WHERE id=$1',[key,senhaHash]);
          await db.query('DELETE FROM sessoes WHERE usuario_id=$1',[key]);
          row.senha_hash=senhaHash;
        }
        await db.query('INSERT INTO atividade(action,entity,name) VALUES ($1,$2,$3)',[id?'Editou':'Cadastrou',e,row.nome]);
        return serialize(e,row);
      });
    } catch(error) { dbError(error); }
  }
  async remove(session:Session,entity:string,id:string) {
    const e=ensureEntity(entity);authorizeWrite(session,e);guardProtected(e,id);
    if(e==='usuarios'&&id===session.id) throw new BadRequestException('Você não pode excluir a própria conta.');
    try {
      return await this.db.transaction(async db=>{
        const row=(await db.query<Row>('DELETE FROM '+e+' WHERE id=$1 RETURNING nome',[id])).rows[0];
        if(!row)throw new NotFoundException('Registro não encontrado.');
        await db.query('INSERT INTO atividade(action,entity,name) VALUES ($1,$2,$3)',['Excluiu',e,row.nome]);
        return {ok:true};
      });
    } catch(error) { dbError(error); }
  }
  async dashboard(session:Session) {
    const data: Record<string,unknown>={};
    for(const e of entities.filter(e=>session.permissoes.includes(e))) data[e]=await this.list(session,e);
    const {rows}=await this.db.query('SELECT action,entity,name,created_at FROM atividade WHERE entity=ANY($1::text[]) ORDER BY id DESC LIMIT 10',[session.permissoes]);
    return {data,logs:rows.map(r=>({...r,created_at:new Date(r.created_at).toISOString()}))};
  }
}

const bodyExamples = {
  cliente:{summary:'Cliente',value:{nome:'Ana Silva',email:'ana@example.com',telefone:'(51) 99999-0100',cidade:'Porto Alegre',status:'Ativo'}},
  produto:{summary:'Produto',value:{nome:'Mouse',sku:'MS-099',categoria:'Acessórios',preco:99.9,estoque:5,status:'Ativo'}},
  imovel:{summary:'Imóvel',value:{nome:'Apartamento 1 dormitório',codigo:'AP-102',preco:310000,bairro:'Centro',endereco:'Rua Fictícia, 200',status:'Ativo'}},
  usuario:{summary:'Usuário',value:{nome:'Ana Silva',email:'ana@example.com',perfil:'operador',status:'Ativo'}},
  perfil:{summary:'Perfil',value:{nome:'Comercial',descricao:'Acessa clientes',permissoes:['clientes']}}
};
@ApiTags('Cadastros')
@ApiCookieAuth(COOKIE)
@Controller()
@UseGuards(SessionGuard)
export class RecordsController {
  constructor(private readonly records:RecordsService) {}
  @Get('dashboard') dashboard(@Req() req:AuthRequest) { return this.records.dashboard(req.sessionUser); }
  @ApiParam({name:'entity',enum:entities})
  @Get(':entity') list(@Req() req:AuthRequest,@Param('entity') entity:string) { return this.records.list(req.sessionUser,entity); }
  @ApiParam({name:'entity',enum:entities})
  @Get(':entity/:id') get(@Req() req:AuthRequest,@Param('entity') entity:string,@Param('id') id:string) { return this.records.get(req.sessionUser,entity,id); }
  @ApiParam({name:'entity',enum:entities})
  @ApiBody({schema:{type:'object'},examples:bodyExamples})
  @Post(':entity') create(@Req() req:AuthRequest,@Param('entity') entity:string,@Body() body:unknown) { return this.records.save(req.sessionUser,entity,body); }
  @ApiParam({name:'entity',enum:entities})
  @ApiBody({schema:{type:'object'},examples:bodyExamples})
  @Put(':entity/:id') update(@Req() req:AuthRequest,@Param('entity') entity:string,@Param('id') id:string,@Body() body:unknown) { return this.records.save(req.sessionUser,entity,body,id); }
  @ApiParam({name:'entity',enum:entities})
  @Delete(':entity/:id') remove(@Req() req:AuthRequest,@Param('entity') entity:string,@Param('id') id:string) { return this.records.remove(req.sessionUser,entity,id); }
}
