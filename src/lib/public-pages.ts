const id = document.documentElement.lang === 'id'

async function json(url: URL) {
  const response = await fetch(url, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(8000) })
  if (!response.ok) throw new Error('Unavailable')
  return response.json()
}

async function load() {
  if (!document.querySelector('[data-api]')) return
  const config = await json(new URL('/config.json', location.origin))
  if (typeof config?.apiBaseUrl !== 'string' || !config.apiBaseUrl.trim()) return
  const base = new URL(config.apiBaseUrl, location.origin)
  if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) return
  base.pathname = base.pathname.replace(/\/+$/, '') + '/'
  const log = document.querySelector<HTMLElement>('[data-api=changelog]')
  if (log) return showChanges(log, await json(new URL('changelog',base)))
  const status = document.querySelector<HTMLElement>('[data-api=status]')
  if (status) watchStatus(status, new URL('status',base))
  const root = document.querySelector<HTMLElement>('[data-api=launcher]')!
  const data = await json(new URL('launcher',base))
  if (data?.ok !== true) return
  function show(field: string, text: string) {
    const node = root.querySelector<HTMLElement>('[data-field="' + field + '"]')
    if (node) node.textContent = text
  }
  const release = data.release
  if (typeof release?.latest_version !== 'string' || !release.latest_version.trim() ||
      !Number.isSafeInteger(release.size) || release.size < 1 ||
      typeof release.sha256 !== 'string' || !/^[a-f\d]{64}$/i.test(release.sha256) ||
      typeof release.download_url !== 'string' || !release.download_url.trim()) return
  const url = new URL(release.download_url, base)
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return
  show('version', release.latest_version)
  show('size', new Intl.NumberFormat(id ? 'id-ID' : 'en-GB').format(release.size) + ' byte' + (id ? '' : 's'))
  show('sha256', release.sha256)
  const info = root.querySelector<HTMLElement>('[data-release-info]')
  if (info) {
    const size = (release.size / 1_000_000).toLocaleString(id ? 'id-ID' : 'en-GB', {maximumSignificantDigits: 4})
    info.textContent = (id ? 'Versi ' : 'Version ') + release.latest_version + ' · ' + size + ' MB'
  }
  const link = root.querySelector<HTMLAnchorElement>('[data-download]')!
  link.href = url.href
  link.hidden = false
}
function watchStatus(root: HTMLElement, url: URL) {
  const unavailable = id ? 'Belum tersedia' : 'Unavailable'
  const field = (name: string) => root.querySelector<HTMLElement>('[data-field='+name+']')!
  let next = 0
  let timer: number | undefined
  async function update() {
    const data = await json(url).catch(() => null)
    const status = data?.ok === true ? data : null
    const online = status?.status === 'online'
    field('state').classList.toggle('online',online)
    field('state').textContent = online ? 'Online' : status?.status === 'maintenance'
      ? (id ? 'Pemeliharaan' : 'Maintenance') : unavailable
    for (const row of root.querySelectorAll('[data-server-detail]')) {
      row.toggleAttribute('hidden', !status)
    }
    const players = status?.counts?.online_players
    field('players').textContent = Number.isSafeInteger(players) && players >= 0 ? String(players) : unavailable
    const game = status?.versions?.game
    field('game').textContent = typeof game === 'string' && game.trim() ? game : unavailable
  }
  function refresh() {
    clearTimeout(timer)
    if (document.hidden) return
    if (Date.now() >= next) {
      next = Date.now() + 30000
      void update()
    }
    timer = window.setTimeout(refresh, next - Date.now())
  }
  document.addEventListener('visibilitychange',refresh)
  refresh()
}
void load().catch(() => { /* Keep the localized unavailable state. */ })

function showChanges(root: HTMLElement, data: {ok?:boolean; items?:unknown; announcements?:unknown}) {
  if (data?.ok !== true) return
  function render(selector:string, rows:unknown, empty:string, release:boolean) {
    if (!Array.isArray(rows)) return
    const target = root.querySelector(selector)!
    const fragment = document.createDocumentFragment()
    for (const row of rows) {
      if (!row || typeof row !== 'object') continue
      const article = document.createElement('article')
      const title = document.createElement('h3')
      if (release) {
        if (typeof row.component !== 'string' || typeof row.version !== 'string' || !Array.isArray(row.entries)) continue
        title.textContent = row.component + ' ' + row.version
      } else {
        if (typeof row.title !== 'string' || typeof row.body !== 'string') continue
        title.textContent = row.title
      }
      article.append(title)
      if (typeof row.published_at === 'string' && Number.isFinite(Date.parse(row.published_at))) {
        const time = document.createElement('time')
        time.dateTime = row.published_at
        time.textContent = new Date(row.published_at).toLocaleDateString(id?'id-ID':'en-GB',{dateStyle:'long'})
        article.append(time)
      }
      if (release) {
        const list = document.createElement('ul')
        for (const entry of row.entries) {
          if (typeof entry !== 'string') continue
          const line = document.createElement('li')
          line.textContent = entry
          list.append(line)
        }
        article.append(list)
      } else {
        const body = document.createElement('p')
        body.textContent = row.body
        article.append(body)
      }
      fragment.append(article)
    }
    if (!rows.length) target.textContent = empty
    else if (fragment.childElementCount) target.replaceChildren(fragment)
  }
  render('[data-items]',data.items,id?'Belum ada catatan rilis.':'No releases yet.',true)
  render('[data-news]',data.announcements,id?'Belum ada pengumuman.':'No announcements yet.',false)
}
