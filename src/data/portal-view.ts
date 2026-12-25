import { html, render, nothing, type TemplateResult } from 'lit'
import {
  readFeed,
  isDemo,
  type Collection,
  type CommunityRow
} from './community'
import { modes, translator, url, type Page } from './project'
import '../styles/portal.css'
import '../styles/tournaments.css'

const lang = document.documentElement.lang === 'id' ? 'id' : 'en'
const t = translator(lang)
const query = new URLSearchParams(location.search)
const clock = isDemo ? Date.parse('2026-12-18T16:00:00Z') : Date.now()
const fmt = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'id-ID', {
  dateStyle: 'medium',
  timeStyle: 'short'
})
const date = (s: string) => fmt.format(new Date(s))
type Q = Record<string, string>
function href(page: Page, values: Q = {}) {
  const p = new URLSearchParams(values)
  if (isDemo) p.set('demo', query.get('demo')!)
  return url(lang, page) + (p.size ? '?' + p : '')
}
const link = (page: Page, label: string, values: Q = {}) =>
  html`<a class="text-link" href=${href(page, values)}>${label} ↗</a>`
const note = (s: string) => html`<p class="portal-note">${s}</p>`
const retry = () =>
  html`<p class="portal-note">
    ${t('Information is temporarily unavailable.', 'Informasi belum tersedia.')}
    <button class="secondary" @click=${() => location.reload()}>
      ${t('Retry', 'Coba lagi')}
    </button>
  </p>`
async function feed<K extends Collection>(
  key: K,
  draw: (rows: CommunityRow<K>[]) => TemplateResult
) {
  const result = await readFeed(key)
  return result.kind === 'ready'
    ? draw(result.rows)
    : result.kind === 'error'
      ? retry()
      : draw([])
}
const modeName = (id: string) => modes.find((m) => m.id === id)?.name ?? id
const matchLink = (
  m: { id?: string; home: string; away: string; score?: [number, number] },
  mode = ''
) =>
  html`<div class="portal-row">
    <span>${m.home} — ${m.away}</span
    >${m.id ? link('match', m.score?.join(' : ') ?? t('View match', 'Lihat laga'), { id: m.id, ...(mode ? { mode } : {}) }) : (m.score?.join(' : ') ?? '—')}
  </div>`
const playerLink = (id: string | undefined, name: string) =>
  id ? link('player', name, { id }) : name
const tab = (page: Page, label: string, values: Q, active: boolean) =>
  html`<a aria-current=${active ? 'page' : nothing} href=${href(page, values)}
    >${label}</a
  >`
const group = (title: string, body: unknown) =>
  html`<section class="portal-group">
    <h3>${title}</h3>
    ${body}
  </section>`

type Cup = CommunityRow<'competitions'>
const stages = {
  in_progress: t('In progress', 'Berlangsung'),
  upcoming: t('Upcoming', 'Akan datang'),
  completed: t('Completed', 'Selesai')
}
const cupStage = (c: Cup) => (c.status === 'open' ? 'upcoming' : c.status)
const eventId = (c: Cup) => c.id ?? c.name
function ordered(cups: Cup[]) {
  const time = (c: Cup) => Date.parse(c.nextMatch ?? c.startsAt)
  return [...cups].sort((a, b) => time(a) - time(b))
}
function eventCard(c: Cup) {
  const status = c.status === 'open' ? t('Entry open', 'Pendaftaran dibuka') : stages[cupStage(c)]
  return html`<a class="event-row tournament-card" data-cup-stage=${cupStage(c)} href=${href('competitions', { id: eventId(c) })}>
    <div>
      <small>${status}${c.phase ? ' · ' + c.phase[lang] : ''}</small>
      <strong>${c.name}</strong>
      <small>${date(c.startsAt)}${c.endsAt ? ' — ' + date(c.endsAt) : ''}</small>
    </div>
    <div class="tournament-card-side">
      ${c.participants ? html`<span>${c.participants.length} ${t('registered', 'peserta terdaftar')}</span>` : nothing}
      <b>${t('View tournament', 'Lihat turnamen')} ↗</b>
    </div>
  </a>`
}
function featuredTile(c?: Cup) {
  return html`<a
    class="side-tile download-tile tile"
    href=${href('competitions', c ? { id: eventId(c) } : {})}
    ><div class="cup-art" aria-hidden="true"><i></i><i></i><i></i></div>
    <span class="side-icon" aria-hidden="true">★</span>
    <div class="side-copy">
      <h2>${t('Online tournaments', 'Turnamen online')}</h2>
      <p>
        ${c ? c.name + ' · ' + (c.phase?.[lang] ?? stages[cupStage(c)]) : t('Fixtures, qualifiers and playoffs.', 'Jadwal, kualifikasi, dan playoff.')}
      </p>
    </div>
    <span class="corner-link">↗</span></a
  >`
}
async function featured() {
  const f = await readFeed('competitions')
  const rows = f.kind === 'ready' ? ordered(f.rows) : []
  const active = rows.filter((c) => c.status === 'in_progress')
  const nearest =
    active.find((c) => c.nextMatch && Date.parse(c.nextMatch) >= clock) ??
    active[0] ??
    rows.find((c) => cupStage(c) === 'upcoming')
  return html`${featuredTile(nearest)}${active.length > 1 ? html`<a class="all-cups" href=${href('competitions')}>${t('All tournaments', 'Semua turnamen')} →</a>` : nothing}`
}
const timestamp = (value: string) => html`<time datetime=${value}>${date(value)}</time>`
const tournamentTimeZone = fmt.resolvedOptions().timeZone
const timeZoneLabel = t('Local time', 'Waktu lokal') + ' · ' + tournamentTimeZone

function cupWindows(cup: Cup) {
  return [...(cup.matchmaking ?? [])].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
}

function matchmaking(cup: Cup) {
  const now = isDemo ? clock : Date.now()
  const windows = cupWindows(cup)
  const active = windows.find(window => Date.parse(window.startsAt) <= now && now < Date.parse(window.endsAt))
  const next = windows.find(window => Date.parse(window.startsAt) > now)
  const target = active?.endsAt ?? next?.startsAt
  if (cup.status === 'completed') return note(t('The tournament has ended.', 'Turnamen telah selesai.'))
  if (!target) {
    return note(windows.length
      ? t('All matchmaking sessions have ended.', 'Semua sesi matchmaking telah berakhir.')
      : t('The matchmaking schedule has not been announced.', 'Jadwal matchmaking belum diumumkan.'))
  }
  const seconds = Math.max(0, Math.ceil((Date.parse(target) - now) / 1000))
  const units = [
    [Math.floor(seconds / 86400), t('Days', 'Hari')],
    [Math.floor(seconds / 3600) % 24, t('Hours', 'Jam')],
    [Math.floor(seconds / 60) % 60, t('Minutes', 'Menit')],
    [seconds % 60, t('Seconds', 'Detik')]
  ]
  const label = active ? t('Session closes', 'Sesi ditutup') : t('Next session opens', 'Sesi berikutnya dibuka')
  return html`<strong>${active ? t('Matchmaking open', 'Matchmaking dibuka') : t('Matchmaking closed', 'Matchmaking ditutup')}</strong>
    <p>${label} · ${timestamp(target)}</p>
    <div class="cup-countdown" role="timer" aria-label=${label}>
      ${units.map(([value, unit]) => html`<span><b>${String(value).padStart(2, '0')}</b><small>${unit}</small></span>`)}
    </div>`
}

type CupFixture = NonNullable<Cup['qualifiers']>[number]

function cupFixtures(rows: CupFixture[], cup: Cup, panel: string) {
  if (!rows.length) return note(t('No matches published yet.', 'Belum ada laga yang dipublikasikan.'))
  return rows.map(match => {
    const score = match.score?.join(' : ') ?? '–'
    return html`<article class="cup-fixture">
      ${match.startsAt ? timestamp(match.startsAt) : nothing}
      <div class="cup-pair">
        <span>${match.home}</span>
        <b>${match.id ? link('match', match.score ? score : t('Details', 'Detail'), { id: match.id, mode: 'online-competition', cup: eventId(cup), panel }) : score}</b>
        <span>${match.away}</span>
      </div>
      ${match.penalties ? html`<small>${t('Penalties', 'Penalti')} · ${match.penalties.join(' : ')}</small>` : nothing}
    </article>`
  })
}

function cupStandings(cup: Cup) {
  if (!cup.standings?.length) return note(t('Standings have not been published.', 'Klasemen belum dipublikasikan.'))
  const columns = [
    ['played',t('Played','Main')], ['wins',t('Won','Menang')], ['draws',t('Drawn','Seri')],
    ['losses',t('Lost','Kalah')], ['rating','Rating']
  ] as const
  const rows = [...cup.standings].sort((a,b) => b.points - a.points || (b.rating ?? 0) - (a.rating ?? 0))
  const visible = columns.filter(([key]) => rows.some(row => row[key] !== undefined))
  return html`<div class="cup-table"><table aria-label=${t('Tournament standings','Klasemen turnamen')}>
    <thead><tr><th scope="col">#</th><th scope="col">${t('Player','Pemain')}</th>${visible.map(([,label]) => html`<th scope="col">${label}</th>`)}<th scope="col">${t('Points','Poin')}</th></tr></thead>
    <tbody>${rows.map((row,index) => html`<tr><td>${index + 1}</td><th scope="row">${playerLink(row.id,row.player)}</th>
      ${visible.map(([key]) => html`<td>${row[key] ?? '—'}</td>`)}<td><b>${row.points}</b></td></tr>`)}</tbody>
  </table></div>
  <div class="cup-standings-foot">
    ${cup.standingsUpdatedAt ? html`<p class="cup-caption">${t('Last updated','Diperbarui')} · ${timestamp(cup.standingsUpdatedAt)}</p>` : nothing}
    <button class="secondary" @click=${() => location.reload()}>${t('Refresh standings','Muat ulang klasemen')}</button>
  </div>`
}

function cupSchedule(cup: Cup) {
  const times = [
    [t('Entry opens', 'Pendaftaran dibuka'), cup.entryFrom],
    [t('Entry deadline', 'Batas pendaftaran'), cup.entryUntil],
    [t('Kick-off', 'Turnamen dimulai'), cup.startsAt],
    [t('Next match', 'Laga berikutnya'), cup.nextMatch],
    [t('Match deadline', 'Batas pertandingan'), cup.matchDeadline],
    [t('Tournament ends', 'Turnamen berakhir'), cup.endsAt]
  ]
  const windows = cupWindows(cup)
  const start = Date.parse(cup.startsAt)
  const end = Date.parse(cup.endsAt ?? '')
  const progression = cup.status === 'completed' ? 100 : Math.round(Math.min(1, Math.max(0, (clock - start) / (end - start))) * 100)
  return html`<div class="cup-overview">
    ${group(t('Tournament timeline', 'Linimasa turnamen'), html`
      <dl class="cup-dates">${times.filter(([,value]) => value).map(([label,value]) => html`<div><dt>${label}</dt><dd>${timestamp(value!)}</dd></div>`)}</dl>
      ${end > start ? html`<p class="cup-caption">${progression}% ${t('of event time elapsed','dari durasi turnamen telah berlalu')}</p>
        <progress class="cup-progress" max="100" value=${progression} aria-label=${t('Tournament time elapsed','Durasi turnamen yang telah berlalu')}></progress>` : nothing}`)}
    ${group(t('Matchmaking sessions', 'Sesi matchmaking'), windows.length ? html`
      <ol class="cup-sessions">${windows.map(window => html`<li>${timestamp(window.startsAt)} <span>→</span> ${timestamp(window.endsAt)}</li>`)}</ol>`
      : note(t('No separate matchmaking sessions have been published.', 'Belum ada jadwal sesi matchmaking yang dipublikasikan.')))}
  </div>`
}

function cupRules(cup: Cup) {
  return html`${group(t('How to enter in PES 2018', 'Cara mengikuti di PES 2018'), html`
    <ol class="cup-instructions">
      <li>${t('Connect to the Revived server and open PES 2018.', 'Hubungkan ke server Revived lalu buka PES 2018.')}</li>
      <li>${t('From the online menu, open Online Competition and look for', 'Dari menu online, buka Online Competition lalu cari')} <strong>${cup.name}</strong>.</li>
      <li>${t('Enter before the entry deadline and search for opponents during a matchmaking session.', 'Masuk sebelum batas pendaftaran dan cari lawan saat sesi matchmaking dibuka.')}</li>
    </ol>
    ${link('join', t('Connection guide', 'Panduan koneksi'))}`)}
    ${cup.rules ? group(t('Tournament rules', 'Aturan turnamen'), html`<p>${cup.rules[lang]}</p>`) : nothing}
    ${cup.reporting ? group(t('Results & reporting', 'Hasil & pelaporan'), html`<p>${cup.reporting[lang]}</p>`) : nothing}`
}

let displayedCup: Cup | undefined

async function competitions() {
  return feed('competitions', (rows) => {
    const id = query.get('id') ?? query.get('event')
    const stage = query.get('stage')
    if (!id) {
      const defaultStage = Object.keys(stages).find(key => rows.some(cup => cupStage(cup) === key)) ?? 'in_progress'
      const selected = stage && Object.hasOwn(stages,stage) ? stage : defaultStage
      const list = ordered(rows).filter(cup => cupStage(cup) === selected)
      if (selected === 'completed') list.sort((a,b) => Date.parse(b.endsAt ?? b.startsAt) - Date.parse(a.endsAt ?? a.startsAt))
      return html`<nav class="portal-tabs" aria-label=${t('Tournament period','Periode turnamen')}>
        ${Object.entries(stages).map(([key,label]) => tab('competitions', label, { stage: key }, selected === key))}
      </nav>${list.length ? list.map(eventCard) : note(t('No tournaments in this period.', 'Belum ada turnamen pada periode ini.'))}`
    }
    const cup = rows.find(c => eventId(c) === id)
    if (!cup) return html`${link('competitions', t('All tournaments', 'Semua turnamen'))}${note(t('Tournament unavailable.', 'Turnamen belum tersedia.'))}`
    displayedCup = cup
    const panels = {
      overview: t('Overview','Ringkasan'), schedule: t('Schedule','Jadwal'),
      qualifiers: t('Standings','Klasemen'), results: t('Results','Hasil'),
      playoffs: 'Playoffs', rules: t('How to play','Cara ikut')
    }
    const requested = query.get('panel')
    const panel = requested && Object.hasOwn(panels,requested) ? requested : 'overview'
    const fixtureResults = [...(cup.qualifiers ?? []), ...(cup.playoffs ?? []).flatMap(round => round.matches)].filter(match => match.score)
    const results = [...(cup.results ?? fixtureResults)].sort((a,b) => Date.parse(b.startsAt ?? cup.startsAt) - Date.parse(a.startsAt ?? cup.startsAt))
    const facts = [
      [t('Registered players', 'Peserta terdaftar'), cup.participants?.length ?? '—'],
      [t('Participants online', 'Peserta online'), cup.participantsOnline ?? '—'],
      [t('Recorded results', 'Hasil tercatat'), results.length],
      [t('Format', 'Format'), cup.format?.[lang] ?? '—']
    ]
    const content = {
      overview: () => html`${cupSchedule(cup)}
        ${group(t('Latest results','Hasil terbaru'), html`${cupFixtures(results.slice(0,3),cup,panel)}
          ${results.length ? link('competitions', t('All results','Semua hasil'), { id, panel:'results' }) : nothing}`)}`,
      schedule: () => cupSchedule(cup),
      qualifiers: () => html`${group(t('Cup standings','Klasemen turnamen'), cupStandings(cup))}
        ${group(t('Qualifying matches','Laga kualifikasi'), cupFixtures(cup.qualifiers ?? [],cup,panel))}`,
      results: () => group(t('Tournament results','Hasil turnamen'), cupFixtures(results,cup,panel)),
      playoffs: () => html`<div class="rounds cup-bracket">${cup.playoffs?.length
        ? cup.playoffs.map(round => group(round.title?.[lang] ?? round.round, cupFixtures(round.matches,cup,panel)))
        : note(t('The playoff draw has not been published.', 'Bagan playoff belum dipublikasikan.'))}</div>`,
      rules: () => cupRules(cup)
    }
    return html`${link('competitions', t('All tournaments','Semua turnamen'), { stage: cupStage(cup) })}
      <header class="cup-header" data-cup-stage=${cupStage(cup)}>
        <div class="cup-title">
          <small>${stages[cupStage(cup)]}${cup.phase ? ' · ' + cup.phase[lang] : ''}</small>
          <h2>${cup.name}</h2>
          <p>${timestamp(cup.startsAt)}${cup.endsAt ? html` — ${timestamp(cup.endsAt)}` : nothing}</p>
          ${cup.winner ? html`<p><strong>${t('Winner','Juara')} · ${cup.winner}</strong></p>` : nothing}
          ${cup.status !== 'completed' ? html`<a class="action" href=${href('competitions',{id,panel:'rules'})}>${t('How to enter','Cara ikut')} ↗</a>` : nothing}
        </div>
        <section class="cup-window" aria-label="Matchmaking">
          <div data-matchmaking></div>
          <small>${timeZoneLabel}</small>
        </section>
      </header>
      <dl class="cup-facts">${facts.map(([label,value]) => html`<div><dt>${label}</dt><dd>${value}</dd></div>`)}</dl>
      <nav class="portal-tabs cup-tabs" aria-label=${t('Tournament details','Detail turnamen')}>
        ${Object.entries(panels).map(([key,label]) => tab('competitions', label, { id, panel: key }, panel === key))}
      </nav>
      ${content[panel as keyof typeof content]()}
      ${panel === 'overview' || panel === 'rules' ? group(t('Participants', 'Peserta'), cup.participants?.length
        ? html`<ul class="cup-players">${cup.participants.map(player => html`<li>${player}</li>`)}</ul>`
        : note(t('No confirmed participants.', 'Belum ada peserta terkonfirmasi.'))) : nothing}`
  })
}

const categories = {
  event: t('Events', 'Event'),
  maintenance: t('Maintenance', 'Pemeliharaan'),
  data: t('Data updates', 'Pembaruan data'),
  announcement: t('Announcements', 'Pengumuman')
}
async function news(home: boolean) {
  return feed('news', (rows) => {
    const articles = rows
      .filter(
        (a) =>
          Date.parse(a.at) <= clock &&
          (!a.expires || Date.parse(a.expires) > clock)
      )
      .sort(
        (a, b) => b.priority - a.priority || Date.parse(b.at) - Date.parse(a.at)
      )
    const id = home ? null : query.get('id')
    if (id) {
      const a = articles.find((n) => n.id === id)
      if (!a)
        return note(
          t('This bulletin is unavailable.', 'Berita ini tidak tersedia.')
        )
      return html`${link('news', t('All news', 'Semua berita'))}
        <article class="portal-article">
          <small>${categories[a.category]} · ${date(a.at)}</small>
          <h2>${a.title[lang]}</h2>
          <p>${a.summary[lang]}</p>
          <p>${a.body[lang]}</p>
          ${a.event ? link('competitions', t('View event', 'Lihat event'), { id: a.event, panel: 'playoffs' }) : a.pack ? link('downloads', t('View release', 'Lihat rilis'), { pack: a.pack }) : nothing}
        </article>`
    }
    const cat = home ? '' : (query.get('category') ?? '')
    const list = articles
      .filter((a) => !cat || a.category === cat)
      .slice(0, home ? 3 : undefined)
    return html`<div class="section-bar">
        <h2>${t('News', 'Berita')}</h2>
        ${home ? link('news', t('All news', 'Semua berita')) : nothing}
      </div>
      ${home ? nothing : html`<nav class="portal-tabs">${tab('news', t('All', 'Semua'), {}, !cat)}${Object.entries(categories).map(([k, v]) => tab('news', v, { category: k }, cat === k))}</nav>`}
      ${
        list.length
          ? list.map(
              (a) =>
                html`<a class="event-row" href=${href('news', { id: a.id })}
                  ><div>
                    <small>${categories[a.category]} · ${date(a.at)}</small
                    ><strong>${a.title[lang]}</strong>
                    <p>${a.summary[lang]}</p>
                  </div>
                  <b>↗</b></a
                >`
            )
          : note(t('No announcements at the moment.', 'Belum ada pengumuman.'))
      }`
  })
}

const packTitles = {
  windows: 'Windows Connection Setup',
  base: t('Base Data Pack', 'Paket Data Dasar'),
  update: t(
    'Revived Database & License Update',
    'Pembaruan Data & Lisensi Revived'
  )
}
async function downloads(connect: boolean) {
  return feed('downloads', (rows) => {
    const ids = connect ? (['windows'] as const) : (['base', 'update'] as const)
    const chosen = query.get('pack')
    const descriptions = {
      windows: t(
        'Use the connection tool published for your server. Manual setup is available below.',
        'Gunakan alat koneksi yang diterbitkan untuk server kamu. Pengaturan manual tersedia di bawah.'
      ),
      base: t(
        'Optional base database and team identities from the original pack source.',
        'Basis data dan identitas tim opsional dari sumber paket dasar.'
      ),
      update: t(
        'Optional Revived squad and licensing changes for the matching base version.',
        'Pembaruan skuad dan lisensi opsional untuk versi paket dasar yang sesuai.'
      )
    }
    return html`<p class="intro">
        ${connect ? t('PC · Patch 1.05.00 · Data Pack 4.00. Set up the connection, then open PES 2018.', 'PC · Patch 1.05.00 · Data Pack 4.00. Siapkan koneksi, lalu buka PES 2018.') : t('Both data packs are optional for connecting. Install the base before the Revived update.', 'Kedua paket data bersifat opsional untuk koneksi. Pasang paket dasar sebelum pembaruan Revived.')}
      </p>
      ${ids.map((id) => {
        const r = rows.find((p) => p.id === id)
        return html`<section class="download-panel" id=${id}>
          <h2>${packTitles[id]}</h2>
          <p>${descriptions[id]}</p>
          ${
            r
              ? html`<small>${r.version} · ${date(r.at)} · ${r.requires}</small>
                  <p>${r.notes[lang]}</p>
                  <details ?open=${connect || chosen === id}>
                    <summary>
                      ${t('Instructions & release details', 'Petunjuk & detail rilis')}
                    </summary>
                    ${r.server ? html`<p>Server · ${r.server}</p>` : nothing}${r.admin ? html`<p>${t('Administrator access required.', 'Memerlukan akses administrator.')}</p>` : nothing}
                    <p>${r.steps[lang]}</p>
                    <h3>${t('Restore settings', 'Pemulihan')}</h3>
                    <p>${r.restore[lang]}</p>
                    <small>${r.source} · ${r.credit}</small>
                  </details>
                  ${r.href && !isDemo ? html`<a class="button" href=${r.href}>${id === 'base' ? t('Open source page', 'Buka halaman sumber') : id === 'windows' ? t('Download .bat', 'Unduh .bat') : t('Download update', 'Unduh pembaruan')}</a>` : note(t('Download has not been published.', 'Unduhan belum diterbitkan.'))}`
              : note(
                  t(
                    'Release details will appear when published.',
                    'Detail rilis tersedia setelah diterbitkan.'
                  )
                )
          }
        </section>`
      })}
      ${connect ? html`<p>${link('downloads', t('Optional data packs', 'Paket data opsional'))}</p>` : link('join', t('Windows connection setup', 'Pengaturan koneksi Windows'))}`
  })
}
function roomPanel(rows: CommunityRow<'lobbies'>[], mode: string, page: 'modes' | 'co-op' | 'team-play' = 'modes') {
  const open = query.get('slots') === 'open'
  const scope: Q = page === 'modes' ? { mode } : {}
  const rooms = rows.filter(
    (r) =>
      (r.modeId === mode || r.mode === modeName(mode)) &&
      (!open || r.players < r.capacity)
  )
  return html`<nav class="portal-tabs">
      ${tab(page, t('All rooms', 'Semua room'), scope, !open)}${tab(page, t('Available slots', 'Slot tersedia'), { ...scope, slots: 'open' }, open)}
    </nav>
    ${
      rooms.length
        ? rooms.map(
            (r) =>
              html`<details
                class="room-detail"
                ?open=${Boolean(r.id && query.get('room') === r.id)}
              >
                <summary>
                  ${r.name}<b
                    >${r.locked ? t('Private', 'Privat') : ''} ·
                    ${r.players}/${r.capacity}</b
                  >
                </summary>
                <p>
                  ${[r.server, r.lobby, r.block ? t('Block ', 'Blok ') + r.block : ''].filter(Boolean).join(' → ')}
                </p>
                ${r.sides?.map((s) => group(s.name, html`<div class="positions">${s.positions.map((p) => html`<span><b>${p.position}</b> ${p.user ?? t('Available', 'Tersedia')}</span>`)}</div>`))}
                <p>
                  ${t('Open this mode in PES 2018, then select the lobby, block and room shown here.', 'Buka mode ini di PES 2018, lalu pilih lobi, blok, dan room di atas.')}
                </p>
              </details>`
          )
        : note(
            t(
              'No rooms match your selection. Create a room in the game or follow the connection guide.',
              'Belum ada room yang sesuai. Buat room di game atau ikuti panduan koneksi.'
            )
          )
    }
    ${link('join', t('Connection guide', 'Panduan koneksi'))}`
}
function matchesFor(mode: string, key: 'results' | 'live') {
  return feed(key, (rows) => {
    const div = query.get('division')
    const list = rows.filter(
      (r) =>
        (r.modeId === mode || r.mode === modeName(mode)) &&
        (!div || mode !== 'online-divisions' || String(r.division) === div)
    )
    return html`${list.length ? list.map((r) => matchLink(r, mode)) : note(t('No matches to display.', 'Belum ada laga.'))}`
  })
}
async function modeBody(mode: string): Promise<TemplateResult> {
  if (mode === 'friendly-match-lobby')
    return feed('lobbies', (rows) => roomPanel(rows, mode))
  if (mode === 'online-co-op' || mode === 'team-play-lobby') {
    const page = mode === 'online-co-op' ? 'co-op' : 'team-play'
    const rooms = await feed('lobbies', (rows) => roomPanel(rows, mode))
    const clans = page === 'co-op' ? await clanDirectory('modes') : nothing
    return html`${link(page,t('Open full activity page','Buka halaman aktivitas'))}${rooms}${clans}`
  }
  if (mode === 'quick-match') {
    const [live, results] = await Promise.all([
      matchesFor(mode, 'live'),
      matchesFor(mode, 'results')
    ])
    return html`${group(t('Live matches', 'Laga berlangsung'), live)}${group(t('Recent results', 'Hasil terbaru'), results)}
      <details class="room-detail">
        <summary>Matchmaking</summary>
        <p>
          ${t('Open Match → Quick Match in PES 2018 and enter matchmaking to find an opponent.', 'Buka Match → Quick Match di PES 2018 lalu masuk matchmaking untuk mencari lawan.')}
        </p>
      </details>`
  }
  if (mode === 'online-competition')
    return feed(
      'competitions',
      (rows) =>
        html`${ordered(rows)
          .filter((c) => c.status === 'in_progress')
          .map(
            eventCard
          )}${!rows.some((c) => c.status === 'in_progress') ? note(t('No tournaments in progress.', 'Belum ada turnamen berlangsung.')) : nothing}${link('competitions', t('Tournament calendar', 'Kalender turnamen'))}`
    )
  const division = query.get('division') ?? ''
  const ranked = await feed('rankings', (rows) => {
    const list = rows.filter(
      (r) =>
        (r.modeId ?? 'online-divisions') === mode &&
        (!division ||
          mode !== 'online-divisions' ||
          String(r.division) === division)
    )
    return html`${list.length ? list.map((r) => html`<div class="portal-row" data-participant=${r.player.toLowerCase()}><span>#${r.rank} · ${playerLink(r.id, r.player)}</span><strong>${r.points} pts · ${r.rating}</strong></div>`) : note(t('No ranked players yet.', 'Belum ada pemain berperingkat.'))}
      <p class="search-empty" hidden>
        ${t('No matching players.', 'Pemain tidak ditemukan.')}
      </p>`
  })
  return html`${
    mode === 'online-divisions'
      ? html`<label class="field"
          >${t('Division', 'Divisi')}<select
            @change=${(e: Event) => location.assign(href('modes', { mode, division: (e.target as HTMLSelectElement).value }))}
          >
            <option value="">${t('All divisions', 'Semua divisi')}</option>
            ${Array.from({ length: 12 }, (_, i) => html`<option value=${i + 1} ?selected=${division === String(i + 1)}>D${i + 1}</option>`)}
          </select></label
        >`
      : html`<label class="field"
          >${t('Find a participant', 'Cari peserta')}<input
            type="search"
            @input=${(e: Event) => {
              const needle = (e.target as HTMLInputElement).value
                .toLowerCase()
                .trim()
              const rows = Array.from(
                document.querySelectorAll<HTMLElement>('[data-participant]')
              )
              for (const r of rows)
                r.hidden = !r.dataset.participant!.includes(needle)
              const empty = document.querySelector<HTMLElement>('.search-empty')
              if (empty)
                empty.hidden = !rows.length || rows.some((r) => !r.hidden)
            }}
        /></label>`
  }${ranked}${mode === 'online-divisions' ? link('divisions', t('Full division leaderboard', 'Klasemen divisi lengkap'), division ? { division } : {}) : link('rankings', t('Rankings', 'Peringkat'))}${group(t('Recent results', 'Hasil terbaru'), await matchesFor(mode, 'results'))}`
}
async function gameModes() {
  const catalog = await readFeed('modes')
  const entries =
    catalog.kind === 'ready'
      ? modes.filter((m) => catalog.rows.some((r) => r.id === m.id))
      : catalog.kind === 'error'
        ? []
        : modes.slice(0, 1)
  const active = entries.find((m) => m.id === query.get('mode')) ?? entries[0]
  if (!active)
    return catalog.kind === 'error'
      ? retry()
      : note(t('No modes published.', 'Belum ada mode yang diterbitkan.'))
  const groups = [
    t('Friendly', 'Persahabatan'),
    t('Matchmaking', 'Matchmaking'),
    t('Season', 'Musim'),
    t('Tournament', 'Turnamen'),
    'League',
    'Co-op',
    '11v11'
  ]
  return html`<div class="mode-console">
    <nav aria-label=${t('Choose mode', 'Pilih mode')}>
      ${entries.map((m) => tab('modes', m.name, { mode: m.id }, active.id === m.id))}
    </nav>
    <section class="mode-content">
      <header class="mode-banner">
        <small>${groups[modes.indexOf(active)]}</small>
        <h2>${active.name}</h2>
      </header>
      <div class="mode-body">${await modeBody(active.id)}</div>
    </section>
  </div>`
}
async function matchDetail() {
  const id = query.get('id')
  const cup = query.get('cup')
  const cupBack = cup ? link('competitions', t('Back to tournament', 'Kembali ke turnamen'), { id: cup, panel: query.get('panel') ?? 'results' }) : nothing
  const [results, live] = await Promise.all([
    readFeed('results'),
    readFeed('live')
  ])
  const match = [
    ...(results.kind === 'ready' ? results.rows : []),
    ...(live.kind === 'ready' ? live.rows : [])
  ].find((r) => id && r.id === id)
  if (!match)
    return html`${cupBack}${results.kind === 'error' || live.kind === 'error'
      ? retry()
      : note(t('Match unavailable.', 'Laga belum tersedia.'))}`
  return html`<nav class="match-return">${cupBack}${link('matches', t('Match Centre', 'Pusat laga'), { tab: 'playedAt' in match ? 'results' : 'live', mode: match.modeId ?? match.mode })}</nav>
    <div class="portal-banner">
      <small>${match.mode}</small>
      <h2>${match.home} · ${match.away}</h2>
      <p>
        ${'playedAt' in match ? date(match.playedAt) + ' · ' + (match.status === 'final' ? 'Final' : t('Interrupted', 'Terhenti')) : 'Live'}
      </p>
    </div>
    <div class="detail-score">
      ${playerLink(match.homeId, match.home)}<strong>${match.score?.join(' : ') ?? '—'}</strong>${playerLink(match.awayId, match.away)}
    </div>
    ${'penalties' in match && match.penalties ? note(t('Penalties · ', 'Penalti · ') + match.penalties.join(' : ')) : nothing}
    ${'minute' in match && match.minute !== undefined ? note(match.minute + '′') : nothing}
    ${
      match.goals?.length
        ? group(
            t('Goals', 'Gol'),
            match.goals.map(
              (g) =>
                html`<div class="portal-row">
                  <b>${g.minute}′ · ${g.player}</b
                  >${g.assist ? 'Assist · ' + g.assist : ''}
                </div>`
            )
          )
        : nothing
    }`
}
function directoryFilter(e: Event) {
  const input = e.currentTarget as HTMLInputElement
  const value = input.value.trim().toLocaleLowerCase()
  const area = input.closest('[data-directory]')!
  let matches = 0
  for (const row of area.querySelectorAll<HTMLElement>(
    '[data-directory-name]'
  )) {
    row.hidden = !row.dataset.directoryName!.toLocaleLowerCase().includes(value)
    if (!row.hidden) matches++
  }
  area.querySelector<HTMLElement>('[data-directory-empty]')!.hidden =
    matches > 0
}
const searchDirectory = (label: string) =>
  html`<label class="field"
    >${label}<input type="search" @input=${directoryFilter}
  /></label>`
const noDirectoryResults = () =>
  html`<p class="portal-note" data-directory-empty hidden>
    ${t('No matching entries.', 'Tidak ada hasil yang cocok.')}
  </p>`

async function clanDirectory(page: 'modes' | 'co-op') {
  return feed('clans', rows => group(t('Clan directory','Direktori klan'), rows.length ? html`<div data-directory>
    ${searchDirectory(t('Find a clan','Cari klan'))}
    ${rows.map(clan => html`<details class="room-detail" data-directory-name=${clan.name}>
      <summary>${clan.name}<b>${clan.members.length} ${t('members','anggota')}</b></summary>
      ${clan.members.length ? html`<ul class="cup-players">${clan.members.map(member => html`<li>${member}</li>`)}</ul>` : nothing}
      ${clan.room ? link(page, t('View room','Lihat room'), { room: clan.room, ...(page === 'modes' ? { mode: 'online-co-op' } : {}) }) : nothing}
    </details>`)}
    ${noDirectoryResults()}
  </div>` : note(t('No public clans.', 'Belum ada klan publik.'))))
}

async function teamActivity(page: 'co-op' | 'team-play') {
  const mode = page === 'co-op' ? 'online-co-op' : 'team-play-lobby'
  const [rooms,live,results,clans] = await Promise.all([
    feed('lobbies', rows => roomPanel(rows,mode,page)),
    matchesFor(mode,'live'),
    matchesFor(mode,'results'),
    page === 'co-op' ? clanDirectory('co-op') : Promise.resolve(nothing)
  ])
  return html`${group(t('Open rooms','Room lobi'),rooms)}
    <div class="cup-overview">
      ${group(t('Live matches','Laga berlangsung'),live)}
      ${group(t('Recent results','Hasil terbaru'),results)}
    </div>
    ${clans}`
}

async function onlineDivisions() {
  const divisionalMode = 'online-divisions'
  const divisions = Array.from({ length: 12 }, (_, i) => i + 1)
  const selection = Number(query.get('division'))
  const division = divisions.includes(selection) ? selection : 0
  const [ranking, live, results, status] = await Promise.all([
    readFeed('rankings'),
    matchesFor(divisionalMode, 'live'),
    matchesFor(divisionalMode, 'results'),
    readFeed('status')
  ])
  const records = ranking.kind === 'ready'
    ? ranking.rows.filter(row => (row.modeId ?? divisionalMode) === divisionalMode).sort((a,b) => a.rank - b.rank)
    : []
  const leaders = records.slice(0,3)
  const standings = division ? records.filter(row => row.division === division) : records
  const counters = divisions.map(d => records.filter(row => row.division === d).length)
  const maxCount = Math.max(1, ...counters)
  const connected = status.kind === 'ready' ? status.rows[0]?.divisionsPlayers : undefined
  const played = html`<div class="cup-table"><table aria-label=${t('Online Divisions leaderboard','Klasemen Online Divisions')}>
    <thead><tr><th scope="col">#</th><th scope="col">${t('Player','Pemain')}</th><th scope="col">${t('Division','Divisi')}</th><th scope="col">Rating</th><th scope="col">${t('Points','Poin')}</th><th scope="col">${t('W–D–L','M–S–K')}</th></tr></thead>
    <tbody>${standings.map(row => html`<tr data-directory-name=${row.player}>
      <td>${row.rank}</td><th scope="row">${playerLink(row.id,row.player)}</th><td>D${row.division}</td><td>${row.rating}</td><td>${row.points}</td>
      <td>${row.wins === undefined && row.draws === undefined && row.losses === undefined ? '—' : [row.wins ?? '—', row.draws ?? '—', row.losses ?? '—'].join(' / ')}</td>
    </tr>`)}</tbody></table></div>`
  return html`<div class="division-tools">
      <strong>${connected === undefined ? t('Online count unavailable','Jumlah pemain online belum tersedia') : html`${connected} ${t('players online in this mode','pemain online di mode ini')}`}</strong>
      ${link('join', t('Connection guide','Panduan koneksi'))}
    </div>
    ${leaders.length ? group(t('Top of the league','Papan atas'), html`<ol class="division-podium">${leaders.map(row =>
      html`<li><span>#${row.rank}</span><strong>${playerLink(row.id,row.player)}</strong><small>D${row.division} · ${row.rating} Rating</small></li>`)}</ol>`) : nothing}
    ${group(t('Leaderboard','Klasemen'), html`
      <nav class="portal-tabs division-tabs" aria-label=${t('Division filter','Filter divisi')}>
        ${tab('divisions',t('All','Semua'),{},division === 0)}
        ${divisions.map(d => tab('divisions','D' + d,{division:String(d)},division === d))}
      </nav>
      <div data-directory>
        ${standings.length ? html`${searchDirectory(t('Find a player','Cari pemain'))}${played}${noDirectoryResults()}`
          : ranking.kind === 'error' ? retry() : note(t('No ranked players in this division.','Belum ada pemain berperingkat di divisi ini.'))}
      </div>`)}
    ${records.length ? group(t('Rank distribution','Sebaran divisi'), html`<ul class="division-distribution">
      ${divisions.map((d,index) => html`<li><a href=${href('divisions',{division:String(d)})}>D${d}
        <meter max=${maxCount} value=${counters[index]} aria-label=${'D' + d}></meter><b>${counters[index]}</b>
      </a></li>`)}</ul>`) : nothing}
    <div class="cup-overview">
      ${group(t('Live Online Divisions','Online Divisions berlangsung'),live)}
      ${group(t('Match history','Riwayat laga'),results)}
    </div>`
}

function playersDirectory() {
  return feed('rankings', (rows) => {
    const unique = new Map<string, CommunityRow<'rankings'>>()
    for (const row of rows) {
      const key = row.id ?? row.player
      if (!unique.has(key)) unique.set(key, row)
    }
    if (!unique.size)
      return note(
        t(
          'No player profiles have been published.',
          'Belum ada profil pemain yang terbit.'
        )
      )
    return html`<div data-directory>
      ${searchDirectory(t('Find a community player', 'Cari pemain komunitas'))}
      ${[...unique.values()].map(
        (row) =>
          html`<div class="portal-row" data-directory-name=${row.player}>
            <span>${playerLink(row.id, row.player)}</span
            ><strong>D${row.division} · ${row.rating}</strong>
          </div>`
      )}
      ${noDirectoryResults()}
    </div>`
  })
}

function clubsDirectory() {
  const current = query.get('view') === 'footballers' ? 'footballers' : 'teams'
  const selected = query.get('name')
  return feed('leaderboards', (rows) => {
    const entries = rows.filter((row) =>
      current === 'teams'
        ? row.metric === 'teams'
        : row.metric === 'scorers' || row.metric === 'assists'
    )
    const names = [...new Set(entries.map((row) => row.name))]
    const entry = selected
      ? entries.find((row) => row.name === selected)
      : undefined
    const listing = html`<nav class="portal-tabs">
      ${tab('clubs', t('Teams', 'Tim'), {}, current === 'teams')}
      ${tab('clubs', t('Footballers', 'Pesepak bola'), { view: 'footballers' }, current === 'footballers')}
    </nav>`
    if (entry) {
      const labels = {
        teams: t('Team selections', 'Pilihan tim'),
        scorers: t('Goals', 'Gol'),
        assists: t('Assists', 'Asis')
      }
      return html`${listing}
        <div class="portal-banner">
          <h2>${entry.name}</h2>
          ${entry.detail ? html`<p>${entry.detail}</p>` : nothing}
        </div>
        ${entries.filter((row) => row.name === selected).map((row) => html`<div class="portal-row"><span>${labels[row.metric as keyof typeof labels]}</span><strong>${row.value}</strong></div>`)}`
    }
    if (!names.length)
      return html`${listing}${note(t('No records have been published.', 'Belum ada catatan yang terbit.'))}`
    return html`${listing}
      <div data-directory>
        ${searchDirectory(t('Search by name', 'Cari nama'))}
        ${names.map((name) => {
          const detail = entries.find((row) => row.name === name)?.detail
          return html`<div
            class="portal-row directory-row"
            data-directory-name=${name}
          >
            <span
              class=${'identity-mark ' + (current === 'teams' ? 'identity-club' : 'identity-footballer')}
              aria-hidden="true"
            ></span>
            ${link('clubs', name, { view: current, name })}${detail ? html`<small>${detail}</small>` : nothing}
          </div>`
        })}${noDirectoryResults()}
      </div>`
  })
}

async function profile() {
  const id = query.get('id')
  if (!id) return playersDirectory()
  const [rank, history] = await Promise.all([
    readFeed('rankings'),
    readFeed('results')
  ])
  const r = rank.kind === 'ready' ? rank.rows.find((r) => r.id === id) : null
  const matches =
    history.kind === 'ready'
      ? history.rows.filter((m) => id && (m.homeId === id || m.awayId === id))
      : []
  const m = matches[0]
  const name = r?.player ?? (m ? (m.homeId === id ? m.home : m.away) : null)
  if (!name)
    return rank.kind === 'error' || history.kind === 'error'
      ? retry()
      : note(t('Player unavailable.', 'Pemain belum tersedia.'))
  return html`${link('player', t('Community players', 'Pemain komunitas'))}
    <header class="portal-banner">
      <h2>${name}</h2>
      ${r ? html`<p>D${r.division} · Rating ${r.rating} · ${r.points} pts</p>` : nothing}
    </header>
    ${r?.wins !== undefined ? note(t('Wins / draws / losses', 'Menang / seri / kalah') + ' · ' + [r.wins, r.draws ?? '—', r.losses ?? '—'].join(' / ')) : nothing}
    ${link('rankings', t('Rankings', 'Peringkat'))}${group(t('Match history', 'Riwayat laga'), history.kind === 'error' ? retry() : matches.length ? matches.map((r) => matchLink(r)) : note(t('No matches recorded.', 'Belum ada laga tercatat.')))}`
}

for (const container of document.querySelectorAll<HTMLElement>(
  '[data-portal]'
)) {
  const view = container.dataset.portal
  const pages: Record<string, () => Promise<TemplateResult>> = {
    featured,
    competitions,
    modes: gameModes,
    divisions: onlineDivisions,
    'co-op': () => teamActivity('co-op'),
    'team-play': () => teamActivity('team-play'),
    headlines: () => news(true),
    news: () => news(false),
    connect: () => downloads(true),
    downloads: () => downloads(false),
    match: matchDetail,
    player: profile,
    clubs: clubsDirectory
  }
  if (view && pages[view]) {
    if (view === 'featured') render(featuredTile(), container)
    pages[view]()
      .then((result) => {
        render(result, container)
        const timer = container.querySelector<HTMLElement>('[data-matchmaking]')
        const cup = displayedCup
        if (!timer || !cup) return
        render(matchmaking(cup), timer)
        if (!isDemo && cup.status !== 'completed' && cup.matchmaking?.length) {
          const lastWindowEnd = Math.max(...cup.matchmaking.map(window => Date.parse(window.endsAt)))
          if (Date.now() < lastWindowEnd) {
            const interval = window.setInterval(() => {
              render(matchmaking(cup), timer)
              if (Date.now() >= lastWindowEnd) window.clearInterval(interval)
            }, 1000)
          }
        }
      })
      .catch(() => render(retry(), container))
  }
}
