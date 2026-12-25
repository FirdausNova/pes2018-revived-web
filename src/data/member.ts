import { html, render, nothing } from 'lit'
import { url, translator } from './project'
const lang = document.documentElement.lang === 'id' ? 'id' : 'en'
const t = translator(lang)
const root = document.querySelector<HTMLElement>('[data-member]')
let register = false
let notice = ''
let busy = false
async function api(path: string, body?: unknown) {
  const r = await fetch('/api/player/' + path, {
    method: body ? 'POST' : 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  })
  if (!r.ok) throw r.status
  return r.json()
}
async function submit(e: SubmitEvent) {
  e.preventDefault()
  if (busy) return
  const form = e.currentTarget as HTMLFormElement
  const values = Object.fromEntries(new FormData(form))
  busy = true
  notice = ''
  login()
  try {
    await api(register ? 'register' : 'login', values)
    location.replace(url(lang, 'account'))
  } catch (err) {
    notice =
      err === 401
        ? t(
            'Check your username and password.',
            'Periksa nama pengguna dan kata sandi.'
          )
        : err === 409
          ? t('Username unavailable.', 'Nama pengguna sudah digunakan.')
          : err === 429
            ? t('Try again in one minute.', 'Coba lagi dalam satu menit.')
            : t(
                'Unable to complete this request.',
                'Permintaan gagal diproses.'
              )
    form.querySelector<HTMLInputElement>('[name=password]')!.value = ''
  } finally {
    busy = false
    login()
  }
}
function login() {
  if (!root) return
  render(
    html`<div class="auth-tabs">
        ${[false, true].map(
          (v) =>
            html`<button
              ?disabled=${busy}
              aria-pressed=${v === register}
              @click=${() => {
                register = v
                notice = ''
                root.querySelector('form')?.reset()
                login()
              }}
            >
              ${v ? t('Create account', 'Daftar akun') : t('Sign in', 'Masuk')}
            </button>`
        )}
      </div>
      <form class="credentials" @submit=${submit}>
        <label
          >${t('Portal username', 'Nama pengguna portal')}<input
            name="username"
            autocomplete="username"
            required
            minlength="3"
            maxlength="32"
            pattern="[A-Za-z0-9_]{3,32}"
        /></label>
        <label
          >${t('Password', 'Kata sandi')}<input
            name="password"
            type="password"
            required
            minlength="12"
            maxlength="256"
            autocomplete=${register ? 'new-password' : 'current-password'}
        /></label>
        ${register ? html`<small>${t('Use 3–32 letters, digits or underscores for your username and at least 12 characters for your password.', 'Nama pengguna terdiri dari 3–32 huruf, angka, atau garis bawah. Kata sandi minimal 12 karakter.')}</small>` : nothing}
        <p role="status">${notice}</p>
        <button class="button" ?disabled=${busy}>
          ${register ? t('Create player account', 'Buat akun pemain') : t('Sign in', 'Masuk')}
          →
        </button>
      </form>`,
    root
  )
}
type Player = {
  pid: number
  name: string
  division: number
  point: number
  rating: number
  match_num: number
  win_num: number
  draw_num: number
  lose_num: number
}
async function start() {
  if (!root) return
  try {
    const data = await api('session')
    if (root.dataset.member === 'login') {
      location.replace(url(lang, 'account'))
      return
    }
    render(
      html`<div class="member-header">
          <h2>${data.username}</h2>
          <button
            class="secondary"
            @click=${async () => {
              try {
                await api('logout', {})
                location.replace(url(lang, 'login'))
              } catch {
                void start()
              }
            }}
          >
            ${t('Sign out', 'Keluar')}
          </button>
        </div>
        ${
          data.linked
            ? data.players.length
              ? data.players.map(
                  (p: Player) =>
                    html`<article class="player-record">
                      <small>PID ${p.pid}</small>
                      <h2>${p.name}</h2>
                      <p>
                        D${p.division} · Rating ${p.rating} · ${p.point} pts
                      </p>
                      <p>
                        ${t('Matches', 'Laga')} ${p.match_num} ·
                        ${t('Wins / draws / losses', 'Menang / seri / kalah')}
                        ${p.win_num} / ${p.draw_num} / ${p.lose_num}
                      </p>
                    </article>`
                )
              : t(
                  'No player profiles on this game account yet.',
                  'Akun game ini belum memiliki profil pemain.'
                )
            : html`<div class="player-record">
                <h3>${t('Link your game account', 'Tautkan akun game')}</h3>
                <p>
                  ${t('Ask your server administrator to verify ownership and link your portal username to your PES 2018 account. Your players will appear here.', 'Minta admin server memverifikasi kepemilikan akun game dan menautkannya dengan nama pengguna portalmu. Daftar pemain akan muncul di sini.')}
                </p>
              </div>`
        }
        <p>
          <a class="text-link" href=${url(lang, 'modes')}
            >${t('Explore game modes', 'Jelajahi mode game')} →</a
          >
        </p>`,
      root
    )
  } catch (err) {
    if (err === 401) {
      if (root.dataset.member === 'login') login()
      else location.replace(url(lang, 'login'))
      return
    }
    render(
      html`<p>
          ${t('Account service unavailable.', 'Layanan akun tidak tersedia.')}
        </p>
        <button class="secondary" @click=${start}>
          ${t('Retry', 'Coba lagi')}
        </button>`,
      root
    )
  }
}
void start()
