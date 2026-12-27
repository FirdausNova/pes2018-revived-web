import { apiBase } from './api'

declare global { interface Window { revivedLoginCode?: string } }

const t = (en:string,id:string) => document.documentElement.lang === 'id' ? id : en
const unavailable = t('Unavailable','Belum tersedia')
const expired = t('Session expired. Open Profile from the launcher again.','Sesi berakhir. Buka kembali Profil lewat launcher.')
const invalid = t('Link expired or already used. Open Profile again.','Tautan kedaluwarsa atau sudah digunakan. Buka kembali Profil.')
const key = 'revived.session'
type Session = { token:string; until:number; base:string }
const el = (id:string) => document.getElementById(id)!
const text = (id:string,value:unknown) => {
  const valid = (typeof value === 'string' && value.length>0) || typeof value === 'number'
  el(id).textContent = valid ? String(value) : unavailable
}

class Failure extends Error {
  constructor(readonly status:number, readonly retry:string|null) { super() }
}
function message(error:unknown) {
  if (!(error instanceof Failure)) return unavailable
  if (error.status===429) {
    const seconds = Number(error.retry)
    return seconds>0 ? t('Try again in '+seconds+' seconds.','Coba lagi dalam '+seconds+' detik.')
      : t('Too many attempts. Try again later.','Terlalu banyak percobaan. Coba lagi nanti.')
  }
  if (error.status===403) return t('Access denied by the server.','Akses ditolak oleh server.')
  if (error.status===404) return t('Player not found.','Pemain tidak ditemukan.')
  return unavailable
}

function showStats(data:{ overall?:Record<string,unknown>; recent_matches?:unknown }) {
  const metrics = document.querySelectorAll<HTMLElement>('.metrics dd')
  for (const field of metrics) text(field.id,data.overall?.[field.id])
  const list = el('recent')
  const rows = data.recent_matches
  if (!Array.isArray(rows)) return
  if (!rows.length) {
    list.textContent = t('No matches yet.','Belum ada riwayat laga.')
    return
  }
  const fragment = document.createDocumentFragment()
  for (const match of rows) {
    if (!match || !['HOME','AWAY'].includes(match.side) ||
      !Number.isInteger(match.home_score) || !Number.isInteger(match.away_score)) continue
    const row = document.createElement('article')
    const opponent = document.createElement('span')
    const score = document.createElement('strong')
    const home = match.side === 'HOME'
    const pair = (a:number,b:number) => home ? a+' : '+b : b+' : '+a
    opponent.textContent = 'vs ' + (match.opponent_name || '—')
    if (typeof match.played_at==='string' && Number.isFinite(Date.parse(match.played_at))) {
      const date = document.createElement('small')
      date.textContent = new Date(match.played_at).toLocaleDateString(document.documentElement.lang,{dateStyle:'medium'})
      opponent.prepend(date,document.createElement('br'))
    }
    score.textContent = pair(match.home_score,match.away_score)
    if ((match.home_pk>0 || match.away_pk>0) && Number.isInteger(match.home_pk) && Number.isInteger(match.away_pk))
      score.textContent += ' ('+pair(match.home_pk,match.away_pk)+')'
    row.append(opponent,score)
    fragment.append(row)
  }
  if (fragment.childElementCount) list.replaceChildren(fragment)
}

async function account(loginCode?:string) {
  const form = el('rename') as HTMLFormElement
  const input = el('name') as HTMLInputElement
  const submit = form.querySelector('button')!
  let session:Session|undefined
  let timer:number|undefined
  function signedOut(reason:string) {
    clearTimeout(timer)
    session = undefined
    sessionStorage.removeItem(key)
    el('player').hidden = el('logout').hidden = true
    el('entry').hidden = false
    text('notice',reason)
    form.reset()
    el('player').replaceChildren()
  }
  const saved = sessionStorage.getItem(key)
  if (loginCode===undefined && !saved) return signedOut(t('Not signed in','Belum masuk'))
  const base = await apiBase()
  if (!base || !window.isSecureContext ||
      (base.protocol!=='https:' && !['localhost','127.0.0.1','[::1]'].includes(base.hostname))) {
    signedOut(t('A secure server connection is required.','Koneksi aman ke server diperlukan.'))
    return
  }
  async function request(path:string,method='GET',body?:object) {
    const headers = new Headers()
    if (body) headers.set('Content-Type','application/json')
    if (session) headers.set('Authorization','Bearer '+session.token)
    const response = await fetch(new URL(path,base),{
      method,headers,body:JSON.stringify(body),cache:'no-store',credentials:'omit',
      redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000),
      keepalive:path==='auth/logout'
    })
    if (response.status===401 && session) signedOut(expired)
    if (!response.ok) throw new Failure(response.status,response.headers.get('Retry-After'))
    const data = await response.json()
    if (data?.ok!==true) throw new Error()
    return data
  }

  if (loginCode!==undefined) {
    const value = loginCode.trim()
    if (!value || value.length>128) return signedOut(invalid)
    try {
      const {session:s} = await request('auth/exchange','POST',{code:value})
      if (s?.token_type!=='Bearer' || typeof s.token!=='string' || !s.token.trim() ||
          !Number.isFinite(s.expires_in) || s.expires_in<=0 || !Number.isFinite(Date.parse(s.expires_at))) throw new Error()
      const until = Math.min(Date.parse(s.expires_at), Date.now()+Math.min(3600,s.expires_in)*1000)
      if (until<=Date.now()) return signedOut(expired)
      session = { token:s.token, until, base:base.href }
      sessionStorage.setItem(key,JSON.stringify(session))
    } catch (error) {
      return signedOut(error instanceof Failure && [400,401].includes(error.status) ? invalid : message(error))
    }
  } else {
    try { session = JSON.parse(saved!) } catch { return signedOut(expired) }
    if (!session || session.base!==base.href || typeof session.token!=='string' || !session.token ||
        !Number.isFinite(session.until) || session.until<=Date.now()) return signedOut(expired)
  }
  timer = window.setTimeout(()=>signedOut(expired),session.until-Date.now())
  document.addEventListener('visibilitychange',()=>{
    if (session && session.until<=Date.now()) signedOut(expired)
  })
  el('entry').hidden = true
  el('logout').hidden = false
  el('logout').onclick = async ()=>{
    const revoke = request('auth/logout','POST')
    signedOut(t('Signed out','Kamu sudah keluar'))
    try { await revoke } catch (error) {
      if (!(error instanceof Failure && error.status===401)) text('notice',t('Signed out of this tab. Server logout could not be confirmed.','Sudah keluar dari tab ini. Logout di server belum terkonfirmasi.'))
    }
  }

  const [profile,stats] = await Promise.allSettled([request('me/profile'),request('me/stats')])
  if (!session) return
  el('player').hidden = false
  text('notice',t('Signed in via Revived Connect','Masuk lewat Revived Connect'))
  text('recent',stats.status==='rejected'?message(stats.reason):unavailable)
  if (stats.status==='fulfilled') showStats(stats.value)
  if (profile.status==='rejected' || typeof profile.value.profile?.name!=='string') {
    el('profile').hidden = true
    text('player-name',profile.status==='rejected'?message(profile.reason):unavailable)
    return
  }
  const p = profile.value.profile
  text('player-name',p.name)
  text('player-id',p.steam_id)
  for (const field of ['point','rating','division','manner']) text(field,p[field])
  text('club',p.myclub?.team_name)
  input.value = p.name
  form.hidden = false
  form.onsubmit = async e=>{
    e.preventDefault()
    if (!session || submit.disabled) return
    const name = input.value.replace(/^ +| +$/g,'')
    const invalidName = t('Enter 1–16 characters using the supported character set.','Gunakan 1–16 karakter sesuai ketentuan di atas.')
    if (!/^[\u0020-\u007e\u00a0-\u00ff]{1,16}$/u.test(name)) return text('result',invalidName)
    submit.disabled = input.disabled = true
    text('result',t('Saving…','Menyimpan…'))
    try {
      const result = await request('me/name','PATCH',{name})
      if (!session) return
      if (typeof result.name!=='string') throw new Error()
      input.value = result.name
      text('player-name',result.name)
      text('result',result.changed ? t('Name saved. Reconnect in PES to refresh it.','Nama tersimpan. Hubungkan ulang PES untuk memperbaruinya.') : t('Name unchanged.','Nama tetap sama.'))
    } catch (error) {
      if (!session) return
      const status = error instanceof Failure ? error.status : 0
      text('result',status===409?t('Name already taken.','Nama sudah dipakai.'):status===400?invalidName:message(error))
    } finally {
      submit.disabled = input.disabled = false
    }
  }
}

if (document.querySelector('.account')) {
  window.addEventListener('pageshow',event=>{ if (event.persisted) location.reload() })
  window.addEventListener('pagehide',()=>{ el('player').hidden=true })
  void (async()=>{
    const code = window.revivedLoginCode
    delete window.revivedLoginCode
    if (code!==undefined) sessionStorage.removeItem(key)
    await account(code)
  })().catch(()=>{
    el('player').hidden = true
    el('entry').hidden = false
    text('notice',unavailable)
  })
}
