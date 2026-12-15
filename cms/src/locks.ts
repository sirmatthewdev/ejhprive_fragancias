import { sql } from '@payloadcms/db-postgres'
import type { PayloadRequest } from 'payload'

/**
 * Orders that arrive at the same moment take turns. Every lock belongs to the request's transaction and is released
 * when it commits or rolls back, so what is read after taking it can't change before it is written.
 * Local SQLite runs without transactions and for one person: there is nothing to lock.
 */
async function run(req: PayloadRequest, query: ReturnType<typeof sql>): Promise<void> {
  const db = req.payload.db as unknown as { name: string; sessions?: Record<string, { db: { execute: (q: unknown) => Promise<unknown> } }> }
  if (db.name !== 'postgres') return
  const id = await req.transactionID
  const session = id == null ? undefined : db.sessions?.[String(id)]
  // without a transaction the lock would be released at once and protect nothing
  if (!session) throw new Error('Se necesita una transacción para reservar stock o numerar.')
  await session.db.execute(query)
}

/** One at a time through the numbering of orders or complaint sheets. */
export const lockNumbering = (req: PayloadRequest, what: 'orders' | 'complaints') =>
  run(req, sql`select pg_advisory_xact_lock(hashtext(${`ejh:${what}`}))`)

/** Holds an order while its status changes. */
export const lockOrder = (req: PayloadRequest, id: number | string) =>
  run(req, sql`select id from orders where id = ${Number(id)} for update`)

/** Holds the products of an order, always in the same sequence so two orders never wait for each other. */
export async function lockProducts(req: PayloadRequest, ids: (number | string)[]) {
  for (const id of [...new Set(ids.map(Number))].sort((a, b) => a - b)) await run(req, sql`select id from products where id = ${id} for update`)
}
