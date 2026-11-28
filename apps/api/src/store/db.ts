import { readFileSync } from 'node:fs'
import pg from 'pg'

/*
  Acceso mínimo a Postgres: consultas parametrizadas y transacciones. La misma interfaz la
  implementa PGlite en las pruebas, así el repositorio SQL se prueba contra Postgres real (WASM)
  con la migración de Supabase.
*/

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>
export type Query = (sql: string, params?: unknown[]) => Promise<{ rows: Row[] }>

export interface Db {
  query: Query
  tx<T>(fn: (q: Query) => Promise<T>): Promise<T>
  close(): Promise<void>
}

export function pgDb(url: string, opts: { ssl: boolean; caFile?: string }): Db {
  // Con certificado de Supabase se verifica la cadena; sin él, TLS cifra pero no autentica al servidor.
  const ssl = !opts.ssl ? undefined : opts.caFile ? { ca: readFileSync(opts.caFile, 'utf8'), rejectUnauthorized: true } : { rejectUnauthorized: false }
  const pool = new pg.Pool({ connectionString: url, max: 5, ssl, statement_timeout: 10_000 })
  return {
    query: (sql, params) => pool.query(sql, params as unknown[]),
    async tx(fn) {
      const client = await pool.connect()
      try {
        await client.query('begin')
        const out = await fn((sql, params) => client.query(sql, params as unknown[]))
        await client.query('commit')
        return out
      } catch (e) {
        await client.query('rollback').catch(() => undefined)
        throw e
      } finally {
        client.release()
      }
    },
    close: () => pool.end(),
  }
}
