import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'
import { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'

const derive = promisify(scrypt)
const credentials = z.object({
  username: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_]{3,32}$/),
  password: z.string().min(12).max(256)
})
const mapping = z.object({
  username: credentials.shape.username,
  accountId: z.number().int().positive()
})
const digest = (value) => createHash('sha256').update(value).digest('hex')
const ttl = 8 * 60 * 60 * 1000

export function playerAccounts(db, dev, attributes, payload) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS members(username TEXT PRIMARY KEY COLLATE NOCASE,salt TEXT NOT NULL,hash TEXT NOT NULL,account_id INTEGER UNIQUE)'
  )
  const sessions = new Map()
  const attempts = new Map()
  const cookie = dev ? 'revived_player_dev' : '__Host-revived_player'
  const lookup = db.prepare('SELECT * FROM members WHERE username=?')
  const dummySalt = randomBytes(16).toString('hex')
  let game
  function gameDb() {
    if (!game && process.env.REVIVED_GAME_DB)
      game = new DatabaseSync(process.env.REVIVED_GAME_DB, { readOnly: true })
    return game
  }
  async function link(req, reply) {
    const { username, accountId } = await payload(req, mapping)
    if (!gameDb()) return reply(503)
    if (
      !lookup.get(username) ||
      !game.prepare('SELECT id FROM accounts WHERE id=?').get(accountId)
    )
      return reply(404)
    const updated = db
      .prepare(
        'UPDATE OR IGNORE members SET account_id=? WHERE username=? AND (account_id IS NULL OR account_id=?)'
      )
      .run(accountId, username, accountId)
    return reply(updated.changes ? 200 : 409)
  }
  async function handle(req, res, path, reply) {
    const now = Date.now()
    for (const [k, v] of sessions) if (v.until <= now) sessions.delete(k)
    for (const [k, v] of attempts) if (v.until <= now) attempts.delete(k)
    const raw = (req.headers.cookie || '')
      .split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith(cookie + '='))
      ?.slice(cookie.length + 1)
    const key = digest(raw || '')
    if (
      ['/api/player/register', '/api/player/login'].includes(path) &&
      req.method === 'POST'
    ) {
      const peer = req.socket.remoteAddress || ''
      let counter = attempts.get(peer)
      if (!counter) {
        counter = { count: 0, until: now + 60000 }
        attempts.set(peer, counter)
      }
      if (counter.count >= 12) return reply(429)
      counter.count++
      const { username, password } = await payload(req, credentials)
      const register = path.endsWith('/register')
      const record = lookup.get(username)
      const salt = register
        ? randomBytes(16).toString('hex')
        : record?.salt || dummySalt
      const result = await derive(password, salt, 64)
      if (register) {
        const change = db
          .prepare(
            'INSERT OR IGNORE INTO members(username,salt,hash) VALUES(?,?,?)'
          )
          .run(username, salt, result.toString('hex'))
        if (!change.changes) return reply(409)
      } else if (
        !record ||
        !timingSafeEqual(result, Buffer.from(record.hash, 'hex'))
      )
        return reply(401)
      const token = randomBytes(32).toString('base64url')
      sessions.delete(key)
      sessions.set(digest(token), {
        username: record?.username || username,
        until: now + ttl
      })
      res.setHeader(
        'Set-Cookie',
        cookie + '=' + token + attributes + '; Max-Age=' + ttl / 1000
      )
      return reply(200)
    }
    const session = sessions.get(key)
    if (!session) return reply(401)
    if (path === '/api/player/logout' && req.method === 'POST') {
      sessions.delete(key)
      res.setHeader('Set-Cookie', cookie + '=' + attributes + '; Max-Age=0')
      return reply(200)
    }
    if (path === '/api/player/session' && req.method === 'GET') {
      const { username, account_id } = lookup.get(session.username)
      if (!account_id)
        return reply(200, { username, linked: false, players: [] })
      if (!gameDb()) return reply(503)
      const players = game
        .prepare(
          'SELECT pid,name,rating,division,point,match_num,win_num,draw_num,lose_num FROM players WHERE account_id=? ORDER BY pid'
        )
        .all(account_id)
      return reply(200, { username, linked: true, players })
    }
    return reply(404)
  }
  return { handle, link, gameDb }
}
