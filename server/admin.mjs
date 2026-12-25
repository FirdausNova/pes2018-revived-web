import { playerAccounts } from './player.mjs'
import { operations } from './operations.mjs'
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'

const duration = 8 * 60 * 60 * 1000
const digest = (value) => createHash('sha256').update(value).digest()
const localized = (size) =>
  z.object({
    en: z.string().trim().min(1).max(size),
    id: z.string().trim().min(1).max(size)
  })
const article = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/),
  category: z.enum(['event', 'maintenance', 'data', 'announcement']),
  title: localized(150),
  summary: localized(500),
  body: localized(12000),
  published: z.boolean(),
  revision: z.number().int().nonnegative()
})
const login = z.object({
  username: z.string().max(100),
  password: z.string().max(512)
})

function localPassword(dir) {
  const file = join(dir, 'dev-password.txt')
  try {
    writeFileSync(file, randomBytes(24).toString('base64url'), {
      flag: 'wx',
      mode: 0o600
    })
  } catch (e) {
    if (e.code !== 'EEXIST') throw e
  }
  return readFileSync(file, 'utf8').trim()
}

async function payload(req, schema) {
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > 120000) throw new Error('Invalid input')
    chunks.push(chunk)
  }
  return schema.parse(JSON.parse(Buffer.concat(chunks).toString('utf8')))
}

export function adminMiddleware({ dev = false } = {}) {
  const dir =
    process.env.REVIVED_ADMIN_DIR ||
    join(homedir(), '.pes2018-revived', dev ? 'preview' : 'admin')
  const user = process.env.REVIVED_ADMIN_USER || 'admin'
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const password =
    process.env.REVIVED_ADMIN_PASSWORD || (dev && localPassword(dir))
  if (!password || password.length < 12)
    throw new Error('Set REVIVED_ADMIN_PASSWORD to at least 12 characters.')
  const secret = digest(password)
  const db = new DatabaseSync(join(dir, 'portal.sqlite'))
  db.exec(
    'PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS articles(id TEXT PRIMARY KEY,data TEXT NOT NULL,revision INTEGER NOT NULL)'
  )
  const sessions = new Map()
  let failures = 0,
    reset = 0
  const cookie = dev ? 'revived_dev' : '__Host-revived_admin'
  const attributes =
    '; Path=/; HttpOnly; SameSite=Strict' + (dev ? '' : '; Secure')
  const players = playerAccounts(db, dev, attributes, payload)
  function middleware(req, res, next) {
    const path = (req.url || '').split('?')[0]
    if (!path.startsWith('/api/editor/') && !path.startsWith('/api/player/'))
      return next()
    const reply = (status, data = {}) => {
      res.writeHead(status, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      })
      res.end(JSON.stringify(data))
    }
    async function handle() {
      const method = req.method
      if (
        dev &&
        (!['localhost', '127.0.0.1', '[::1]'].includes(
          (req.headers.host || '').replace(/:\d+$/, '')
        ) ||
          !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(
            req.socket.remoteAddress
          ))
      )
        return reply(403)
      if (method === 'POST') {
        const origin = req.headers.origin
        if (
          origin !== (dev ? 'http://' : 'https://') + req.headers.host ||
          req.headers['content-type']?.split(';')[0] !== 'application/json'
        )
          return reply(403)
      }
      if (path.startsWith('/api/player/'))
        return players.handle(req, res, path, reply)
      const now = Date.now()
      for (const [key, expires] of sessions)
        if (expires <= now) sessions.delete(key)
      const token = (req.headers.cookie || '')
        .split(';')
        .map((c) => c.trim())
        .find((c) => c.startsWith(cookie + '='))
        ?.slice(cookie.length + 1)
      const key = token ? digest(token).toString('hex') : ''
      if (path === '/api/editor/login' && method === 'POST') {
        if (now >= reset) {
          failures = 0
          reset = now + 60000
        }
        if (failures >= 8) return reply(429)
        const body = await payload(req, login)
        if (
          !timingSafeEqual(secret, digest(body.password)) ||
          body.username !== user
        ) {
          failures++
          return reply(401)
        }
        failures = 0
        sessions.delete(key)
        const fresh = randomBytes(32).toString('base64url')
        sessions.set(digest(fresh).toString('hex'), now + duration)
        res.setHeader(
          'Set-Cookie',
          cookie + '=' + fresh + attributes + '; Max-Age=' + duration / 1000
        )
        return reply(200, { username: user })
      }
      const list = () =>
        db
          .prepare('SELECT data FROM articles ORDER BY rowid DESC')
          .all()
          .map((row) => JSON.parse(row.data))
      if (path === '/api/editor/public/news' && method === 'GET') {
        const items = list()
          .filter((a) => a.published)
          .map(({ revision, published, ...a }) => a)
        return reply(200, { items })
      }
      if (!sessions.has(key)) return reply(401)
      if (path === '/api/editor/operations' && method === 'GET') {
        const query = new URL(req.url, 'http://localhost').searchParams
        return reply(200, operations(db, players.gameDb, query))
      }
      if (path === '/api/editor/link-player' && method === 'POST')
        return players.link(req, reply)
      if (path === '/api/editor/session' && method === 'GET')
        return reply(200, { username: user })
      if (path === '/api/editor/logout' && method === 'POST') {
        sessions.delete(key)
        res.setHeader('Set-Cookie', cookie + '=' + attributes + '; Max-Age=0')
        return reply(200)
      }
      if (path === '/api/editor/news' && method === 'GET')
        return reply(200, { items: list() })
      if (path === '/api/editor/news' && method === 'POST') {
        const a = await payload(req, article)
        const previous = db
          .prepare('SELECT data FROM articles WHERE id=?')
          .get(a.id)
        const old = previous && JSON.parse(previous.data)
        const data = {
          ...a,
          revision: a.revision + 1,
          at:
            a.published && !old?.published
              ? new Date().toISOString()
              : old?.at || new Date().toISOString()
        }
        const result =
          a.revision === 0
            ? db
                .prepare('INSERT OR IGNORE INTO articles VALUES(?,?,?)')
                .run(a.id, JSON.stringify(data), 1)
            : db
                .prepare(
                  'UPDATE articles SET data=?,revision=? WHERE id=? AND revision=?'
                )
                .run(JSON.stringify(data), data.revision, a.id, a.revision)
        return reply(result.changes ? 200 : 409, result.changes ? data : {})
      }
      reply(404)
    }
    handle().catch((e) =>
      reply(
        e instanceof z.ZodError ||
          e instanceof SyntaxError ||
          e.message === 'Invalid input'
          ? 400
          : 500
      )
    )
  }
  return middleware
}
