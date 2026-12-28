import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Pool } from 'pg';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { gerarHash } from './senha';

export type Db = { query<T = any>(sql: string, parameters?: any[]): Promise<{ rows: T[]; rowCount?: number | null }> };

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy, Db {
  private readonly pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME || 'adminlab',
    user: process.env.DB_USER || 'adminlab',
    password: process.env.DB_PASSWORD,
    max: 10,
    connectionTimeoutMillis: 5000,
  });

  async query<T = any>(sql: string, parameters: any[] = []) {
    const result = await this.pool.query(sql, parameters);
    return { rows: result.rows as T[], rowCount: result.rowCount };
  }

  // Um único cliente mantém BEGIN / COMMIT / ROLLBACK na mesma conexão.
  async transaction<T>(work: (db: Db) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const value = await work({
        query: async <R = any>(sql: string, parameters: any[] = []) => {
          const r = await client.query(sql, parameters);
          return { rows: r.rows as R[], rowCount: r.rowCount };
        },
      });
      await client.query('COMMIT');
      return value;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async onModuleInit() {
    // As migrações são aplicadas uma única vez, antes de aceitar requisições.
    await this.transaction(async (db) => {
      await db.query('SELECT pg_advisory_xact_lock(715339)');
      await db.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
      const root = resolve(process.cwd(), 'database');
      const bancoNovo = !(await db.query('SELECT 1 FROM schema_migrations LIMIT 1')).rows.length;
      for (const name of (await readdir(root)).filter(n => n.endsWith('.sql')).sort()) {
        if ((await db.query('SELECT name FROM schema_migrations WHERE name=$1', [name])).rows.length) continue;
        await db.query(await readFile(resolve(root, name), 'utf8'));
        await db.query('INSERT INTO schema_migrations(name) VALUES ($1)', [name]);
      }
      if (!process.env.DEMO_PASSWORD) {
        if (bancoNovo) await db.query('DELETE FROM clientes; DELETE FROM produtos; DELETE FROM imoveis; DELETE FROM usuarios;');
        await this.criarPrimeiroAdmin(db);
      }
    });
  }

  private async criarPrimeiroAdmin(db: Db) {
    const { ADMIN_EMAIL, ADMIN_SENHA } = process.env;
    if (!ADMIN_EMAIL || !ADMIN_SENHA) return;
    if ((await db.query('SELECT 1 FROM usuarios WHERE senha_hash IS NOT NULL LIMIT 1')).rows.length) return;
    if (ADMIN_SENHA.length < 10) throw new Error('ADMIN_SENHA deve ter pelo menos 10 caracteres.');
    await db.query('INSERT INTO usuarios(id,nome,email,perfil,status,senha_hash) VALUES ($1,$2,$3,$4,$5,$6)',
      [randomUUID(), 'Administrador', ADMIN_EMAIL.trim().toLowerCase(), 'admin', 'Ativo', await gerarHash(ADMIN_SENHA)]);
  }

  async onModuleDestroy() { await this.pool.end(); }
}
