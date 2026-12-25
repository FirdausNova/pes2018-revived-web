const pageSize = 20

const searchMembers = `
  SELECT username, account_id AS accountId FROM members
  WHERE instr(lower(username), lower(?)) > 0 OR CAST(account_id AS TEXT) = ?
  ORDER BY username COLLATE NOCASE LIMIT ? OFFSET ?`

const searchGame = `
  SELECT a.id AS accountId, p.pid, p.name, p.rating, p.division, p.match_num AS matches
    FROM accounts a LEFT JOIN players p ON p.account_id = a.id
   WHERE instr(lower(COALESCE(p.name, '')), lower(?)) > 0
      OR CAST(a.id AS TEXT) = ? OR CAST(p.pid AS TEXT) = ?
   ORDER BY a.id DESC, p.pid LIMIT ? OFFSET ?`

function emulatorAdminUrl() {
  try {
    const link = new URL(process.env.REVIVED_EMULATOR_ADMIN_URL)
    if (['http:', 'https:'].includes(link.protocol) && !link.username && !link.password) {
      return link.href
    }
  } catch {
    // The native server console is optional.
  }
}

export function operations(db, openGameDb, query) {
  const search = (query.get('q') ?? '').trim().slice(0, 64)
  const source = query.get('source') === 'game' ? 'game' : 'portal'
  const offset = Math.min(1000000, Math.max(0, Number.parseInt(query.get('offset'), 10) || 0))
  const metrics = db.prepare(`
    SELECT COUNT(*) AS articles, coalesce(sum(json_extract(data, '$.published')), 0) AS published
    FROM articles
  `).get()
  const members = db.prepare('SELECT COUNT(*) AS registered, COUNT(account_id) AS linked FROM members').get()
  let players = source === 'portal' ? db.prepare(searchMembers).all(search, search, pageSize + 1, offset) : []
  let game = { state: 'unconfigured' }
  try {
    const gameDb = openGameDb()
    if (gameDb) {
      const counts = gameDb.prepare(`
        SELECT (SELECT count(*) FROM accounts) AS accounts, (SELECT count(*) FROM players) AS players
      `).get()
      const hasCups = gameDb.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='competitions'").get()
      const cups = hasCups ? gameDb.prepare(`
        SELECT c.compe_id AS id, c.compe_name AS name, c.enabled, c.player_capacity AS capacity,
               c.duration_minutes AS duration,
               (SELECT count(*) FROM comp_entries e WHERE e.compe_id = c.compe_id) AS entries,
               (SELECT phase FROM comp_playoffs p WHERE p.compe_id = c.compe_id) AS phase
        FROM competitions c
        WHERE c.compe_mode <> 'MYCLUB'
        ORDER BY c.enabled DESC, c.compe_id DESC
      `).all() : []
      if (source === 'game') players = gameDb.prepare(searchGame).all(search, search, search, pageSize + 1, offset)
      game = { state: 'ready', ...counts, cups }
    }
  } catch {
    game = { state: 'unavailable' }
  }
  return {
    metrics: { ...metrics, ...members },
    game,
    nativeAdmin: emulatorAdminUrl(),
    players: players.slice(0, pageSize),
    hasMore: players.length > pageSize,
    pageSize
  }
}
