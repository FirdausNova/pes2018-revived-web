const indonesia = document.documentElement.lang === 'id'
const t = (en: string, id: string) => indonesia ? id : en
const locale = indonesia ? 'id-ID' : 'en-GB'
const unavailable = t('Unavailable', 'Belum tersedia')
const empty = {
  live: t('No matches in progress. Check back at kick-off.', 'Belum ada laga berlangsung. Cek lagi saat kick-off.'),
  lobbies: t('No active rooms. Open a lobby in PES 2018.', 'Belum ada room aktif. Buka lobi di PES 2018 untuk mulai bermain.'),
  results: t('Results appear here after the first match.', 'Hasil akan tampil setelah laga pertama selesai.'),
  rankings: t('No players ranked yet.', 'Belum ada pemain di klasemen.'),
  leaderboards: t('No records for this category yet.', 'Belum ada catatan untuk kategori ini.')
}
type Feed = keyof typeof empty
type Row = Record<string, unknown>
const count = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
function label(value: unknown) {
  return typeof value === 'string' && value.trim() ? value : '—'
}
function element(tag: string, style: string, text = '') {
  const node = document.createElement(tag)
  node.className = style
  node.textContent = text
  return node
}
function crest(path: unknown, origin: string) {
  const box = element('span', 'crest')
  box.ariaHidden = 'true'
  if (typeof path === 'string' && /^\/api\/web\/v1\/assets\/club\/[1-9]\d{0,6}\.png$/.test(path)) {
    const image = new Image(26, 26)
    image.alt = ''
    image.onerror = () => image.remove()
    image.src = new URL(path, origin).href
    box.append(image)
  }
  return box
}
function score(value: unknown) {
  return Array.isArray(value) && value.length === 2 && value.every(count) ? value.join(' : ') : ''
}
function match(row: Row, origin: string, live: boolean) {
  const item = element('div','fixture')
  const sides = element('div','sides')
  sides.append(element('span','',label(row.home)), crest(row.homeLogo,origin),
    element('b','score',score(row.score) || '–'), crest(row.awayLogo,origin), element('span','',label(row.away)))
  const details = [label(row.mode)]
  if (!live) {
    if (row.status === 'interrupted') details.push(t('Interrupted','Terhenti'))
    if (score(row.penalties)) details.push(t('Pens ','Penalti ') + score(row.penalties))
    if (typeof row.playedAt === 'string' && Number.isFinite(Date.parse(row.playedAt))) {
      details.push(new Date(row.playedAt).toLocaleString(locale,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}))
    }
  }
  item.append(sides,element('small','',details.join(' · ')))
  return item
}
function lobby(row: Row) {
  const item = element('div','line')
  const name = element('strong','who',label(row.name))
  name.append(element('small','',label(row.mode) + (row.locked ? t(' · Private',' · Privat') : '')))
  item.append(name,element('b','score',count(row.players) && count(row.capacity) ? row.players + '/' + row.capacity : '—'))
  return item
}
function ranked(row: Row, index: number, origin: string) {
  const item = element('div','line')
  const division = row.metric === undefined
  const title = label(division ? row.player : row.name)
  const person = element('strong','who',title)
  const number = division ? row.points : row.value
  const metric = row.metric === 'active' ? t('Matches played','Laga dimainkan') :
    row.metric === 'goals' ? t('Goals scored','Gol dicetak') : t('Conceded per match','Kebobolan per laga')
  const detail = [count(row.division) ? 'D' + row.division : '', count(row.rating) ? 'Rating ' + row.rating : ''].filter(Boolean)
  person.append(element('small','',division ? detail.join(' · ') : metric))
  item.append(element('span','place',String(count(row.rank) ? row.rank : index + 1)),
    division ? crest(row.clubImage,origin) : element('span','initial',Array.from(title)[0].toUpperCase()),
    person,element('b','value',typeof number === 'number' && Number.isFinite(number) ? number.toLocaleString(locale) : '—'))
  return item
}

export function startHome(root: HTMLElement, base: URL, json: (url: URL) => Promise<any>) {
  const previous = new Map<Feed,string>()
  let leaders: Row[] | undefined
  let metric = 'active'
  function display(key: Feed, rows?: Row[]) {
    const signature = JSON.stringify(rows ?? null)
    if (previous.get(key) === signature) return
    previous.set(key,signature)
    const panel = root.querySelector<HTMLElement>('[data-feed='+key+']')!
    if (!rows?.length) {
      panel.textContent = rows ? empty[key] : unavailable
      return
    }
    panel.replaceChildren(...rows.map((row,i) => {
      if (key === 'live' || key === 'results') return match(row,base.origin,key === 'live')
      if (key === 'lobbies') return lobby(row)
      return ranked(row,i,base.origin)
    }))
  }
  function showLeaders() {
    display('leaderboards',leaders?.filter(row => row.metric === metric).slice(0,5))
  }
  const buttons = root.querySelectorAll<HTMLButtonElement>('[data-metric]')
  buttons.forEach(button => button.addEventListener('click', () => {
    metric = button.dataset.metric!
    buttons.forEach(tab => tab.setAttribute('aria-pressed',String(tab === button)))
    showLeaders()
  }))
  function change(node: HTMLElement, text: string) {
    if (node.textContent === text) return
    node.textContent = text
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      node.animate([{opacity:0.45,transform:'translateY(3px)'},{opacity:1,transform:'translateY(0)'}],220)
  }
  async function update(key: Feed | 'status') {
    const path = new URL(base.href)
    path.pathname = base.pathname.replace(/\/+$/, '') + '/' + key
    if (['leaderboards','rankings','results'].includes(key)) path.search = '?limit=5'
    const data = await json(path).catch(() => null)
    if (key === 'status') {
      const status = data?.ok === true ? data : null
      const field = (key: string) => root.querySelector<HTMLElement>('[data-field='+key+']')!
      const state = field('state')
      state.classList.toggle('online',status?.status === 'online')
      change(state,status?.status === 'online' ? 'Online' : status?.status === 'maintenance' ? t('Maintenance','Pemeliharaan') : unavailable)
      const players = status?.counts?.online_players
      change(field('players'),count(players) ? players.toLocaleString(locale) : unavailable)
      change(field('game'),label(status?.versions?.game) === '—' ? unavailable : status.versions.game)
      for (const [feed,n] of [['live',status?.counts?.live_matches],['lobbies',status?.counts?.active_lobbies]] as const)
        change(root.querySelector<HTMLElement>('[data-total='+feed+']')!,count(n) ? String(n) : '')
      return
    }
    const rows: Row[] | undefined = data?.ok === true && Array.isArray(data.items) &&
      data.items.every((item: unknown) => item && typeof item === 'object' && !Array.isArray(item)) ? data.items : undefined
    if (key === 'leaderboards') {
      leaders = rows
      showLeaders()
    } else display(key, key === 'rankings' || key === 'results' ? rows?.slice(0,5) : rows)
  }
  let last = -Infinity
  let timer: number | undefined
  function refresh() {
    clearTimeout(timer)
    if (document.hidden) return
    const now = performance.now()
    if (now - last >= 30000) {
      last = now
      for (const key of ['status','live','lobbies','results','rankings','leaderboards'] as const) void update(key)
    }
    timer = window.setTimeout(refresh, Math.ceil(30000 - (now - last)))
  }
  document.addEventListener('visibilitychange',refresh)
  refresh()
}
