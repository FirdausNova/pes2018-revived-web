import { html, render, nothing } from 'lit'
import { keyed } from 'lit/directives/keyed.js'
import { url, translator } from './project'
import { operationsOverview, operationsCups, operationsPlayers, type Operations, type PlayerQuery } from './admin-operations'

type Copy = { en: string; id: string }
type Article = {
  id: string
  category: string
  title: Copy
  summary: Copy
  body: Copy
  published: boolean
  revision: number
}
const lang = document.documentElement.lang === 'id' ? 'id' : 'en'
const t = translator(lang)
const root = document.querySelector<HTMLElement>('[data-editor]')!
const categories = {
  event: t('Event', 'Event'),
  maintenance: t('Maintenance', 'Pemeliharaan'),
  data: t('Data update', 'Pembaruan data'),
  announcement: t('Announcement', 'Pengumuman')
}
const empty = (): Article => ({
  id: '',
  category: 'announcement',
  title: { en: '', id: '' },
  summary: { en: '', id: '' },
  body: { en: '', id: '' },
  published: false,
  revision: 0
})
let articles: Article[] = []
let current = empty()
let username = ''
let busy = false
let notice = ''
let draftDirty = false
const sections = {
  overview: t('Overview', 'Ringkasan'),
  accounts: t('Player accounts', 'Akun pemain'),
  cups: t('Tournaments', 'Turnamen'),
  news: t('News desk', 'Redaksi berita')
}
let tab: keyof typeof sections = 'overview'
let linkNotice = ''
let ops: Operations | undefined
let opsError = ''
let playerQuery: PlayerQuery = { q: '', source: 'portal', offset: 0 }
let playerRequest = 0
let newsLoaded = false

async function request(path: string, body?: unknown) {
  const result = await fetch('/api/editor/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  if (!result.ok) throw result.status
  return result.json()
}
function errorMessage(e: unknown) {
  if (e === 401)
    return t(
      'Incorrect username or password.',
      'Nama pengguna atau kata sandi salah.'
    )
  if (e === 429)
    return t(
      'Too many attempts. Try again in a minute.',
      'Terlalu banyak percobaan. Coba lagi dalam satu menit.'
    )
  if (e === 409)
    return t(
      'Another edit or slug already exists. Reload the article list or choose a different slug.',
      'Ada perubahan lain atau slug sudah dipakai. Muat ulang daftar atau pilih slug lain.'
    )
  if (e === 400)
    return t(
      'Check the required fields in both languages.',
      'Periksa kolom wajib dalam kedua bahasa.'
    )
  return t(
    'Admin service unavailable. Try again.',
    'Layanan admin tidak tersedia. Coba lagi.'
  )
}
function move(page: 'admin' | 'staff') {
  location.replace(url(lang, page))
}
function login() {
  async function submit(e: SubmitEvent) {
    e.preventDefault()
    if (busy) return
    const form = e.currentTarget as HTMLFormElement
    const fields = new FormData(form)
    busy = true
    try {
      await request('login', {
        username: fields.get('username'),
        password: fields.get('password')
      })
      move('admin')
    } catch (e) {
      notice = errorMessage(e)
      form.querySelector<HTMLInputElement>('[name=password]')!.value = ''
    } finally {
      busy = false
      login()
    }
  }
  render(
    html`<form class="login-box" @submit=${submit}>
      <label
        >${t('Username', 'Nama pengguna')}<input
          name="username"
          autocomplete="username"
          required
          maxlength="100"
      /></label>
      <label
        >${t('Password', 'Kata sandi')}<input
          type="password"
          name="password"
          autocomplete="current-password"
          required
          maxlength="512"
      /></label>
      <p class="notice" role="status">${notice}</p>
      <button class="button" ?disabled=${busy}>${t('Sign in', 'Masuk')}</button>
    </form>`,
    root
  )
}
function choose(a: Article) {
  if (
    draftDirty &&
    !confirm(
      t('Discard unsaved changes?', 'Buang perubahan yang belum disimpan?')
    )
  )
    return
  current = structuredClone(a)
  draftDirty = false
  notice = ''
  dashboard()
}
async function save(e: SubmitEvent) {
  e.preventDefault()
  if (busy) return
  const form = e.currentTarget as HTMLFormElement
  const values = new FormData(form)
  const value = (key: string) => String(values.get(key) || '').trim()
  const copy = (key: string) => ({
    en: value(key + '-en'),
    id: value(key + '-id')
  })
  const published = (e.submitter as HTMLButtonElement)?.value === 'publish'
  const body = {
    ...current,
    id: current.revision ? current.id : value('slug'),
    category: value('category'),
    title: copy('title'),
    summary: copy('summary'),
    body: copy('body'),
    published
  }
  busy = true
  try {
    const saved: Article = await request('news', body)
    current = saved
    articles = [saved, ...articles.filter((a) => a.id !== saved.id)]
    notice = saved.published
      ? t('News published.', 'Berita diterbitkan.')
      : t('Draft saved.', 'Draf disimpan.')
    draftDirty = false
  } catch (e) {
    if (e === 401) return move('staff')
    notice = errorMessage(e)
  } finally {
    busy = false
    dashboard()
  }
}
async function logout() {
  if (
    draftDirty &&
    !confirm(
      t('Discard unsaved changes and sign out?', 'Buang perubahan dan keluar?')
    )
  )
    return
  try {
    await request('logout', {})
    move('staff')
  } catch (e) {
    if (e === 401) return move('staff')
    notice = errorMessage(e)
    dashboard()
  }
}
function switchTab(next: typeof tab) {
  if (next === tab || busy) return
  if (
    draftDirty &&
    !confirm(
      t('Discard unsaved changes?', 'Buang perubahan yang belum disimpan?')
    )
  )
    return
  draftDirty = false
  tab = next
  dashboard()
  if (next === 'news' && !newsLoaded) void loadNews()
  else if (next !== 'news') void loadOperations(playerQuery)
}
async function loadNews() {
  notice = ''
  try {
    articles = (await request('news')).items
    newsLoaded = true
  } catch (err) {
    if (err === 401) return move('staff')
    notice = errorMessage(err)
  }
  dashboard()
}
async function loadOperations(query: PlayerQuery) {
  const requestId = ++playerRequest
  const filter = new URLSearchParams({ ...query, offset: String(query.offset) })
  opsError = ''
  try {
    const result: Operations = await request('operations?' + filter)
    if (requestId !== playerRequest) return
    playerQuery = query
    ops = result
  } catch (err) {
    if (requestId !== playerRequest) return
    if (err === 401) return move('staff')
    opsError = errorMessage(err)
  }
  dashboard()
}
async function linkAccount(e: SubmitEvent) {
  e.preventDefault()
  if (busy) return
  const form = e.currentTarget as HTMLFormElement
  const data = new FormData(form)
  busy = true
  try {
    await request('link-player', {
      username: data.get('username'),
      accountId: Number(data.get('accountId'))
    })
    linkNotice = t('Game account linked.', 'Akun game berhasil ditautkan.')
    form.reset()
    void loadOperations(playerQuery)
  } catch (err) {
    if (err === 401) return move('staff')
    linkNotice =
      err === 404
        ? t(
            'Portal user or game account was not found.',
            'Pengguna portal atau akun game tidak ditemukan.'
          )
        : err === 409
          ? t(
              'One of these accounts already has a different link.',
              'Salah satu akun sudah memiliki tautan lain.'
            )
          : err === 503
            ? t(
                'Game database has not been connected.',
                'Basis data game belum tersambung.'
              )
            : errorMessage(err)
  } finally {
    busy = false
    dashboard()
  }
}
function dashboard() {
  const operationalPanel = opsError
    ? html`<p role="status">${opsError}</p><button class="secondary" @click=${() => loadOperations(playerQuery)}>${t('Retry','Coba lagi')}</button>`
    : ops
      ? tab === 'overview' ? operationsOverview(ops) : tab === 'cups' ? operationsCups(ops) :
        operationsPlayers(ops, playerQuery, loadOperations, row => {
          const input = root.querySelector<HTMLInputElement>(row.username ? '[name=username]' : '[name=accountId]')
          if (input) {
            input.value = row.username ?? String(row.accountId)
            input.focus()
          }
        })
      : html`<p role="status">${t('Loading records…','Memuat data…')}</p>`
  render(
    html`<header class="bar">
        <strong>PES 2018 REVIVED</strong>
        <div class="actions">
          ${username}<button class="secondary" @click=${logout}>
            ${t('Sign out', 'Keluar')}
          </button>
        </div>
      </header>
      <div class="admin-console">
      <nav class="admin-nav" aria-label=${t('Admin sections','Bagian admin')}>
        ${Object.entries(sections).map(([key,label]) => html`<button aria-pressed=${tab === key} @click=${() => switchTab(key as typeof tab)}>${label}</button>`)}
      </nav>
      <div class="admin-workspace">
        ${tab === 'overview' || tab === 'cups' ? operationalPanel : nothing}
        ${tab === 'accounts' ? html`
          <div class="admin-accounts">
            <section><h2>${t('Account directory','Direktori akun')}</h2>${operationalPanel}</section>
            <form class="admin-block" @submit=${linkAccount}>
              <h3>${t('Link player','Tautkan pemain')}</h3>
              <p>${t('Verify ownership, then enter the portal username and game account ID.', 'Verifikasi kepemilikan, lalu masukkan nama pengguna portal dan ID akun game.')}</p>
              <label>${t('Portal username', 'Nama pengguna portal')}<input name="username" required pattern="[A-Za-z0-9_]{3,32}"/></label>
              <label>${t('Game account ID', 'ID akun game')}<input name="accountId" type="number" min="1" step="1" required/></label>
              <button class="button" ?disabled=${busy}>${t('Link account', 'Tautkan akun')}</button>
              <p class="notice" role="status">${linkNotice}</p>
            </form>
          </div>` : nothing}
        ${tab === 'news' && !newsLoaded
          ? html`<p role="status">${notice || t('Loading articles…','Memuat berita…')}</p>${notice ? html`<button class="secondary" @click=${loadNews}>${t('Retry','Coba lagi')}</button>` : nothing}`
          : nothing}
      ${
        tab === 'news' && newsLoaded
          ? html`<div class="editor-grid">
              <aside class="editor-menu">
                <button @click=${() => choose(empty())}>
                  + ${t('New article', 'Berita baru')}
                </button>
                ${articles.map((a) => html`<button aria-current=${a.id === current.id ? 'true' : nothing} @click=${() => choose(a)}>${a.title[lang]}<small>${a.published ? t('Published', 'Terbit') : t('Draft', 'Draf')}</small></button>`)}
              </aside>
              ${keyed(
                current,
                html`<form
                  @submit=${save}
                  @input=${() => {
                    draftDirty = true
                  }}
                >
                  <label
                    >Slug<input
                      name="slug"
                      .value=${current.id}
                      required
                      pattern="[a-z0-9](?:[a-z0-9]|-){0,79}"
                      ?readOnly=${current.revision > 0}
                      placeholder="community-cup"
                  /></label>
                  <label
                    >${t('Category', 'Kategori')}<select name="category">
                      ${Object.entries(categories).map(([k, v]) => html`<option value=${k} .selected=${current.category === k}>${v}</option>`)}
                    </select></label
                  >
                  ${(['en', 'id'] as const).map(
                    (code) =>
                      html`<fieldset>
                        <legend>
                          ${code === 'en' ? 'English' : 'Bahasa Indonesia'}
                        </legend>
                        <label
                          >${t('Title', 'Judul')}<input
                            name=${'title-' + code}
                            .value=${current.title[code]}
                            required
                            maxlength="150"
                        /></label>
                        <label
                          >${t('Summary', 'Ringkasan')}<textarea
                            name=${'summary-' + code}
                            .value=${current.summary[code]}
                            required
                            maxlength="500"
                          ></textarea>
                        </label>
                        <label
                          >${t('Article', 'Isi berita')}<textarea
                            name=${'body-' + code}
                            rows="4"
                            .value=${current.body[code]}
                            required
                            maxlength="12000"
                          ></textarea>
                        </label>
                      </fieldset>`
                  )}
                  <p role="status" class="notice">${notice}</p>
                  <div class="actions">
                    <button class="button" value="publish" ?disabled=${busy}>
                      ${t('Publish', 'Terbitkan')}
                    </button>
                    <button class="secondary" value="draft" ?disabled=${busy}>
                      ${current.published ? t('Return to draft', 'Kembalikan ke draf') : t('Save draft', 'Simpan draf')}
                    </button>
                    ${current.published ? html`<a class="text-link" href=${url(lang, 'news') + '?id=' + encodeURIComponent(current.id)}>${t('Read article', 'Baca berita')} ↗</a>` : nothing}
                  </div>
                </form>`
              )}
            </div>`
          : nothing
      }</div></div>`,
    root
  )
}
async function start() {
  const onLogin = root.dataset.editor === 'login'
  try {
    const session = await request('session')
    if (onLogin) return move('admin')
    username = session.username
    dashboard()
    await loadOperations(playerQuery)
  } catch (e) {
    if (e === 401) {
      if (onLogin) login()
      else move('staff')
      return
    }
    render(
      html`<p role="status">${errorMessage(e)}</p>
        <button class="secondary" @click=${start}>
          ${t('Retry', 'Coba lagi')}
        </button>`,
      root
    )
  }
}
if (root) void start()
