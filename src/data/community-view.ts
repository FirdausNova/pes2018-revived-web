import { hasSource, isDemo, readFeed, type CommunityRow } from './community'
import { translator, url } from './project'
import { placeholder } from './identity'

const lang = document.documentElement.lang === 'id' ? 'id' : 'en'
const t = translator(lang)
const params = new URLSearchParams(location.search)
const formatDate = new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short'
})
const formatNumber = new Intl.NumberFormat(lang === 'id' ? 'id-ID' : 'en-GB')

function node<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const element = document.createElement(tag)
  element.className = className
  element.textContent = text
  return element
}

function syncLinks() {
  for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-tab], [data-lang-link]')) {
    const target = new URL(link.href)
    target.search = params.toString()
    if (link.dataset.tab) target.searchParams.set('tab', link.dataset.tab)
    link.href = target.pathname + target.search
  }
}

if (isDemo) {
  const scenario = params.get('demo')!
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href^="/"]')) {
    const target = new URL(link.href)
    target.searchParams.set('demo', scenario)
    link.href = target.pathname + target.search + target.hash
  }
}

syncLinks()
function detailLink(page:'match'|'player',id:string,label:string,mode?:string){
  const target = node('a','text-link',label)
  const search = new URLSearchParams({id})
  if(mode) search.set('mode',mode)
  if(isDemo) search.set('demo',params.get('demo')!)
  target.href=url(lang,page)+'?'+search
  return target
}

function dateLabel(iso: string) {
  const time = node('time', '', formatDate.format(new Date(iso)))
  time.dateTime = iso
  return time
}

function scoreLine(home: string, away: string, score?: [number, number], penalties?: [number, number]) {
  const line = node('div', 'score-line')
  const scorebox = node('div', 'scorebox')
  scorebox.append(node('strong', 'score', score ? score.join(' : ') : '–'))
  if (penalties) scorebox.append(node('span', 'penalties', t('Pens ','Pen. ') + penalties.join(' : ')))
  function side(name: string, position: string) {
    const team = node('span', 'team ' + position + '-team')
    team.append(placeholder('user', name), node('span', 'score-name', name), placeholder('club', name))
    return team
  }
  line.append(side(home,'home'), scorebox, side(away,'away'))
  return line
}

function recentResults(rows: CommunityRow<'results'>[]) {
  const list = node('ul', 'recent-fixtures')
  function participant(user: string, club: string | undefined, side: string) {
    const block = node('span', 'fixture-side ' + side)
    const name = node('span', 'fixture-name', user)
    name.title = user
    const crest = placeholder('club', club ?? '')
    if (club) {
      crest.title = club
      crest.removeAttribute('aria-hidden')
      crest.setAttribute('role','img')
      crest.setAttribute('aria-label',club)
      const hue = Array.from(club).reduce((sum,ch) => sum * 31 + ch.charCodeAt(0) | 0, 0)
      crest.style.filter = 'hue-rotate(' + Math.abs(hue % 360) + 'deg)'
    }
    block.append(placeholder('user',user),name,crest)
    return block
  }
  for (const match of rows) {
    const row = node('li', 'fixture')
    const line = node('div','fixture-line')
    line.append(participant(match.home,match.homeTeam,'home'),node('strong','fixture-score',match.score.join(' : ')),participant(match.away,match.awayTeam,'away'))
    const meta = node('div','fixture-meta')
    meta.append(match.status === 'final' ? 'Final' : t('Interrupted','Terhenti'))
    if (match.penalties) meta.append(' · ' + t('Pens ','Pen. ') + match.penalties.join('–'))
    meta.append(' · ',dateLabel(match.playedAt))
    if(match.id){
      const score=line.querySelector('.fixture-score')!
      const a=detailLink('match',match.id,score.textContent??'',match.modeId)
      a.setAttribute('aria-label',match.home+' '+a.textContent+' '+match.away)
      score.replaceChildren(a)
    }
    row.append(line,meta)
    list.append(row)
  }
  return list
}

function scoreList(rows: (CommunityRow<'results'> | CommunityRow<'live'>)[]) {
  const list = node('ul', 'score-list')
  for (const match of rows) {
    const item = node('li', 'score-card')
    const meta = node('div', 'score-meta')
    meta.append(node('span', '', match.mode))
    if ('playedAt' in match) {
      meta.append(dateLabel(match.playedAt), node('span', '', match.status === 'final' ? 'Final' : t('Interrupted','Terhenti')))
    } else {
      meta.append(node('span', 'live-text', match.minute === undefined ? 'Live' : 'Live · ' + match.minute + '′'))
    }
    item.append(meta, scoreLine(match.home, match.away, match.score, 'penalties' in match ? match.penalties : undefined))
    if(match.id) item.append(detailLink('match',match.id,t('Match details','Detail laga'),match.modeId))
    list.append(item)
  }
  return list
}

function table(headers: string[], rows: string[][], emphasis: number, label: string, avatars = false) {
  const container = node('div', 'community-table-wrap')
  container.tabIndex = 0
  container.setAttribute('role', 'region')
  container.setAttribute('aria-label', label)
  const grid = node('table', 'community-table')
  const head = grid.createTHead().insertRow()
  for (const name of headers) {
    const col = node('th', '', name)
    col.scope = 'col'
    head.append(col)
  }
  const body = grid.createTBody()
  for (const values of rows) {
    const row = body.insertRow()
    for (const [index, value] of values.entries()) {
      const cell = node(index === emphasis ? 'th' : 'td', '', value)
      if (index === emphasis) cell.scope = 'row'
      if (index === emphasis && avatars) cell.prepend(placeholder('user', value))
      row.append(cell)
    }
  }
  container.append(grid)
  return container
}

function lobbyTable(rows: CommunityRow<'lobbies'>[]) {
  return table(
    ['Room', t('Game mode','Mode game'), t('Players','Pemain'), 'Status'],
    rows.map(room => [
      room.name, room.mode, room.players + ' / ' + room.capacity,
      room.players === room.capacity ? t('Full','Penuh') : room.locked ? t('Private','Privat') : t('Open','Terbuka')
    ]),
    0, t('Rooms','Daftar room')
  )
}

function rankingTable(rows: CommunityRow<'rankings'>[]) {
  const grid = table(
    [t('Rank','Posisi'), t('Player','Pemain'), t('Division','Divisi'), t('Points','Poin'), 'Rating'],
    rows.map(entry => [String(entry.rank), entry.player, 'D' + entry.division, formatNumber.format(entry.points), formatNumber.format(entry.rating)]),
    1, 'Online Divisions', true
  )
  grid.querySelectorAll('tbody th').forEach((cell,i)=>{
    const r=rows[i]
    if(r.id) cell.replaceChildren(placeholder('user',r.player),detailLink('player',r.id,r.player))
  })
  return grid
}

async function showCommunity(section: HTMLElement) {
  const view = section.dataset.community
  const selected = params.get('tab')
  const tab = selected === 'live' || selected === 'lobbies' ? selected : 'results'
  const collection = view === 'matches' ? tab : view === 'recent' ? 'results' : 'rankings'
  if (view === 'recent' && !hasSource) return

  const message = section.querySelector<HTMLElement>('[data-feed-message]')!
  const content = section.querySelector<HTMLElement>('[data-feed-content]')!
  const form = section.querySelector<HTMLFormElement>('[data-filter]')
  const emptied = {
    results: t('No completed or interrupted matches have been recorded.','Belum ada laga selesai atau terhenti yang tercatat.'),
    live: t('No matches are live right now.','Saat ini tidak ada laga yang berlangsung.'),
    lobbies: t('No rooms are open right now.','Saat ini tidak ada room yang terbuka.'),
    rankings: t('No players are ranked yet.','Belum ada pemain yang masuk peringkat.'),
    competitions: t('No competitions are scheduled.','Belum ada kompetisi yang dijadwalkan.')
  }
  if (isDemo) section.querySelector('[data-demo-notice]')?.removeAttribute('hidden')
  section.querySelectorAll<HTMLElement>('[data-tab]').forEach(link => {
    if (link.dataset.tab === tab) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  })
  if (collection === 'lobbies') section.querySelector('[data-lobby-guide]')?.removeAttribute('hidden')
  if (view !== 'recent' && hasSource) message.textContent = t('Loading server data…','Memuat data server…')

  async function render<K extends 'results' | 'live' | 'lobbies' | 'rankings' >(
    key: K,
    draw: (rows: CommunityRow<K>[]) => HTMLElement,
    filter?: (row: CommunityRow<K>) => boolean
  ) {
    const feed = await readFeed(key)
    if (view === 'recent') section.hidden = false
    if (feed.kind === 'unconfigured') {
      message.textContent = t('Community information is currently unavailable.','Informasi komunitas belum tersedia.')
      return
    }
    if (feed.kind !== 'ready') {
      content.replaceChildren()
      message.textContent = t('Server unavailable. ','Server tidak tersedia. ')
      const retry=node('button','secondary',t('Retry','Coba lagi'))
      retry.onclick=()=>location.reload()
      message.append(retry)
      return
    }
    const entries = feed.rows
    function update() {
      const rows = filter ? entries.filter(filter) : entries
      content.replaceChildren()
      message.textContent = !entries.length ? emptied[key] : !rows.length ? t('No entries match these filters.','Tidak ada data yang sesuai dengan filter.') : ''
      if (rows.length) content.append(draw(rows))
    }
    if (form && filter) {
      form.hidden = false
      const fields = Array.from(form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input:not([type=hidden]), select'))
      for (const field of fields) field.value = params.get(field.name) ?? ''
      form.addEventListener('submit', event => {
        event.preventDefault()
        for (const field of fields) {
          if (field.value.trim()) params.set(field.name, field.value.trim())
          else params.delete(field.name)
        }
        const query = params.toString()
        history.replaceState(null, '', location.pathname + (query ? '?' + query : ''))
        syncLinks()
        update()
      })
    }
    update()
  }

  if (collection === 'results') {
    await render('results', rows => view === 'recent' ? recentResults(rows.slice(0, 6)) : scoreList(rows), view === 'recent' ? undefined : row => {
      const query = (params.get('q') ?? '').trim().toLocaleLowerCase(lang)
      const mode = params.get('mode')
      return (!mode || row.mode === mode) && [row.home, row.away].some(name => name.toLocaleLowerCase(lang).includes(query))
    })
  } else if (collection === 'live' || collection === 'lobbies') {
    async function refresh() {
      if (collection === 'live') await render('live', rows => scoreList(rows.filter(r=>!params.get('mode') || r.mode===params.get('mode'))))
      else await render('lobbies', lobbyTable)
      if (hasSource && !isDemo) window.setTimeout(() => {
        if (!document.hidden) void refresh()
        else document.addEventListener('visibilitychange', refresh, { once: true })
      }, 30_000)
    }
    await refresh()
  }
  else if (collection === 'rankings') await render('rankings', rankingTable, row => (row.modeId??'online-divisions')==='online-divisions' && (!params.get('division') || String(row.division) === params.get('division')))

}

const community = document.querySelector<HTMLElement>('[data-community]')
if (community) void showCommunity(community)
