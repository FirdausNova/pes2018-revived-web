import { html, nothing, type TemplateResult } from 'lit'
import { translator, url, type Lang } from './project'

const lang: Lang = document.documentElement.lang === 'id' ? 'id' : 'en'
const t = translator(lang)
export type PlayerSource = 'portal' | 'game'
export type PlayerQuery = { q: string; source: PlayerSource; offset: number }
type GameCup = {
  id: number
  name: string
  enabled: number
  entries: number
  capacity: number
  phase: string | null
  duration: number
}
type PlayerRow = {
  username?: string
  accountId: number | null
  pid?: number | null
  name?: string | null
  rating?: number | null
  division?: number | null
  matches?: number | null
}
export type Operations = {
  metrics: { articles: number; published: number; registered: number; linked: number }
  game: { state: 'unconfigured' | 'unavailable' } | { state: 'ready'; accounts: number; players: number; cups: GameCup[] }
  nativeAdmin?: string
  players: PlayerRow[]
  hasMore: boolean
  pageSize: number
}

function table(label: string, columns: string[], rows: TemplateResult[]) {
  return html`<div class="admin-table" tabindex="0" role="region" aria-label=${label}>
    <table aria-label=${label}>
      <thead><tr>${columns.map(column => html`<th scope="col">${column}</th>`)}</tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`
}

function gameState(data: Operations) {
  if (data.game.state === 'ready') return t('Game database connected', 'Basis data game tersambung')
  if (data.game.state === 'unavailable') return t('Unable to read the game database', 'Basis data game gagal dibaca')
  return t('Game database not connected', 'Basis data game belum tersambung')
}

function nativeAdmin(data: Operations) {
  return data.nativeAdmin ? html`<a class="text-link" href=${data.nativeAdmin} target="_blank" rel="noopener noreferrer">
    ${t('Open emulator admin (new tab)', 'Buka admin emulator (tab baru)')} ↗
  </a>` : nothing
}

export function operationsOverview(data: Operations) {
  const stats = [
    [t('Portal accounts', 'Akun portal'), data.metrics.registered],
    [t('Linked accounts', 'Akun tertaut'), data.metrics.linked],
    [t('Published news', 'Berita terbit'), data.metrics.published],
    [t('News drafts', 'Draf berita'), data.metrics.articles - data.metrics.published]
  ]
  return html`<h2>${t('Overview', 'Ringkasan')}</h2>
    <dl class="admin-metrics">${stats.map(([label, value]) => html`<div><dt>${label}</dt><dd>${value}</dd></div>`)}</dl>
    <section class="admin-block">
      <h3>${t('Game server', 'Server game')}</h3>
      <p>${gameState(data)}</p>
      ${data.game.state === 'ready' ? html`<p>${data.game.accounts} ${t('saved accounts', 'akun tersimpan')} · ${data.game.players} ${t('player profiles', 'profil pemain')}</p>` : nothing}
      ${nativeAdmin(data)}
    </section>`
}

export function operationsCups(data: Operations) {
  const phaseNames: Record<string, string> = { QUALIFIER: t('Qualifiers','Kualifikasi'), PLAYOFF: 'Playoff', COMPLETED: t('Completed','Selesai') }
  return html`<h2>${t('In-game tournaments', 'Turnamen dalam game')}</h2>
    <p class="admin-explanation">${t('Edit cup rules, banners, or playoffs in the emulator admin.', 'Atur aturan, banner, atau playoff di admin emulator.')}
      ${nativeAdmin(data)}
    </p>
    ${data.game.state !== 'ready' ? html`<p>${gameState(data)}</p>` :
      !data.game.cups.length ? html`<p>${t('No cups in the game database.', 'Belum ada turnamen di basis data game.')}</p>` :
      table(t('Tournament catalog', 'Katalog turnamen'), ['ID', t('Tournament','Turnamen'), t('In game','Di game'), t('Entries','Peserta'), t('Phase','Fase'), t('Duration','Durasi')],
        data.game.cups.map(cup => html`<tr>
          <td>${cup.id}</td><th scope="row">${cup.name}</th>
          <td>${cup.enabled ? t('Enabled', 'Aktif') : t('Hidden', 'Disembunyikan')}</td>
          <td>${cup.entries} / ${cup.capacity}</td>
          <td>${cup.phase ? phaseNames[cup.phase] ?? cup.phase : '—'}</td><td>${cup.duration} ${t('min', 'menit')}</td>
        </tr>`))}
    <p><a class="text-link" href=${url(lang,'competitions')}>${t('Public tournaments page', 'Halaman turnamen publik')} ↗</a></p>`
}

export function operationsPlayers(
  data: Operations,
  query: PlayerQuery,
  load: (query: PlayerQuery) => void,
  pick: (row: PlayerRow) => void
) {
  const portal = query.source === 'portal'
  const columns = portal
    ? [t('Portal user','Pengguna portal'), t('Game account ID','ID akun game')]
    : [t('Player','Pemain'), t('Game account ID','ID akun game'), 'PID', t('Division','Divisi'), 'Rating', t('Matches','Laga')]
  function search(event: SubmitEvent) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget as HTMLFormElement)
    load({ q: String(fields.get('q') ?? '').trim(), source: fields.get('source') === 'game' ? 'game' : 'portal', offset: 0 })
  }
  return html`<form class="admin-search" @submit=${search}>
    <label>${t('Source','Sumber')}<select name="source">
      <option value="portal" .selected=${portal}>${t('Portal accounts','Akun portal')}</option>
      <option value="game" .selected=${!portal}>${t('Game accounts','Akun game')}</option>
    </select></label>
    <label>${t('Name or account ID','Nama atau ID akun')}<input type="search" name="q" maxlength="64" .value=${query.q}/></label>
    <button class="secondary">${t('Search','Cari')}</button>
  </form>
  ${!portal && data.game.state !== 'ready' ? html`<p>${gameState(data)}</p>` :
    data.players.length ? table(
      t('Account directory','Direktori akun'), columns,
      data.players.map(row => html`<tr><th scope="row">
        ${(portal && row.accountId !== null) || (!portal && !row.accountId)
          ? row.username ?? row.name ?? '—'
          : html`<button class="admin-table-action" type="button" @click=${() => pick(row)}>
              ${row.username ?? row.name ?? t('Empty slot','Slot kosong')}
            </button>`}
      </th><td>${row.accountId ?? t('Unlinked','Belum tertaut')}</td>
      ${portal ? nothing : html`<td>${row.pid ?? '—'}</td><td>${row.division ? 'D' + row.division : '—'}</td>
        <td>${row.rating ?? '—'}</td><td>${row.matches ?? '—'}</td>`}
      </tr>`)) : html`<p>${t('No accounts found.', 'Akun tidak ditemukan.')}</p>`}
  ${query.offset || data.hasMore ? html`<div class="actions admin-pagination">
    <button class="secondary" ?disabled=${query.offset === 0} @click=${() => load({ ...query, offset: Math.max(0, query.offset - data.pageSize) })}>${t('Previous','Sebelumnya')}</button>
    <button class="secondary" ?disabled=${!data.hasMore} @click=${() => load({ ...query, offset: query.offset + data.pageSize })}>${t('Next','Berikutnya')}</button>
  </div>` : nothing}`
}
