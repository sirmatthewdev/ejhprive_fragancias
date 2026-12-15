/**
 * Orders at the same moment, against a disposable Postgres (SQLite has no simultaneous transactions to test).
 * Never point it at the live database: it refuses any host that is not local.
 *
 *   docker run -d --rm --name ejh-prueba-pg -e POSTGRES_PASSWORD=prueba -e POSTGRES_DB=ejh -p 127.0.0.1:15433:5432 postgres:16-alpine
 *   DATABASE_URL=postgres://postgres:prueba@127.0.0.1:15433/ejh NODE_ENV=production npx payload run tests/concurrencia.ts
 */
import { getPayload } from 'payload'

if (!/@(127\.0\.0\.1|localhost):/.test(process.env.DATABASE_URL ?? '')) { console.error('Solo contra una base local.'); process.exit(1) }
const { default: config } = await import('../src/payload.config')
const p = await getPayload({ config })
let bad = 0
const ok = (name: string, pass: boolean, got?: unknown) => { if (!pass) bad++; console.log(pass ? 'OK   ' : 'FALLA', name, pass ? '' : JSON.stringify(got)) }
const customer = { name: 'Prueba', phone: '900000000', delivery: 'retiro' as const }
const products = (await p.find({ collection: 'products', limit: 2, sort: 'id', depth: 0 })).docs
const [a, b] = products.map((x) => x.id)
const setStock = (id: number, sealed: number, decantMl = 0) => p.update({ collection: 'products', id, data: { active: true, stock: { sealed, decantMl } }, context: { fromInventory: true } })
const stock = async (id: number) => (await p.findByID({ collection: 'products', id, depth: 0 })).stock
type Line = { product: number; format: '3' | '5' | '100'; qty: number; unitPrice: number }
const line = (product: number, format: Line['format'] = '100', qty = 1): Line => ({ product, format, qty, unitPrice: 10 })
const order = (items: Line[]) => p.create({ collection: 'orders', data: { customer, items } as never })
const status = (id: number, s: 'confirmado' | 'cancelado') => p.update({ collection: 'orders', id, data: { status: s } })
const done = (r: PromiseSettledResult<unknown>[]) => r.filter((x) => x.status === 'fulfilled').length
const numbers = (r: PromiseSettledResult<{ number?: string | null }>[]) => r.flatMap((x) => (x.status === 'fulfilled' ? [x.value.number] : []))

// numbering
let r = await Promise.allSettled(Array.from({ length: 8 }, () => order([line(a)])))
ok('8 pedidos a la vez: entran todos con número distinto', done(r) === 8 && new Set(numbers(r)).size === 8, [done(r), numbers(r)])
const next = await Promise.allSettled([order([line(a)])])
ok('el siguiente pedido también entra', done(next) === 1, next[0].status === 'rejected' && String(next[0].reason))
const sheet = (i: number) => p.create({ collection: 'complaints', data: { consumer: { name: 'Prueba', docType: 'DNI', docNumber: `0000000${i}`, phone: '900000000', email: 'prueba@example.com', address: 'x' }, kind: 'reclamo', item: { type: 'producto', description: 'x' }, detail: 'x', request: 'x' } as never })
const c = await Promise.allSettled(Array.from({ length: 5 }, (_, i) => sheet(i)))
ok('5 hojas de reclamación a la vez: número distinto', done(c) === 5 && new Set(numbers(c)).size === 5, [done(c), c.find((x) => x.status === 'rejected')])

// last unit
const seq = async (n: number, items: Line[]) => { const out = []; for (let i = 0; i < n; i++) out.push((await order(items)).id); return out }
await setStock(a, 1); let ids = await seq(5, [line(a)])
r = await Promise.allSettled(ids.map((id) => status(id, 'confirmado')))
ok('última unidad, 5 confirmaciones: solo una pasa y queda 0', done(r) === 1 && (await stock(a))?.sealed === 0, [done(r), await stock(a)])
await setStock(a, 0, 10); ids = await seq(5, [line(a, '5')])
r = await Promise.allSettled(ids.map((id) => status(id, 'confirmado')))
ok('10 ml, 5 decants de 5 ml: pasan dos y quedan 0 ml', done(r) === 2 && (await stock(a))?.decantMl === 0, [done(r), await stock(a)])

// the same order confirmed / cancelled twice at once
await setStock(a, 5); ids = await seq(1, [line(a)])
await Promise.allSettled([1, 2, 3].map(() => status(ids[0], 'confirmado')))
ok('mismo pedido confirmado 3 veces: descuenta una', (await stock(a))?.sealed === 4, await stock(a))
await Promise.allSettled([1, 2, 3].map(() => status(ids[0], 'cancelado')))
ok('mismo pedido cancelado 3 veces: repone una', (await stock(a))?.sealed === 5, await stock(a))

// two perfumes in opposite order must not block each other
await setStock(a, 20); await setStock(b, 20)
const x = await seq(4, [line(a), line(b)]), y = await seq(4, [line(b), line(a)])
r = await Promise.allSettled([...x, ...y].map((id) => status(id, 'confirmado')))
ok('pedidos cruzados de dos perfumes: pasan los 8', done(r) === 8 && (await stock(a))?.sealed === 12 && (await stock(b))?.sealed === 12, [done(r), await stock(a), await stock(b), r.find((z) => z.status === 'rejected')])
console.log(bad ? `${bad} fallas` : 'todo bien'); process.exit(bad ? 1 : 0)
