import { mountAvatar, avatarError } from './avatar'
import { toast, clearToast } from './toast'
import { apiBase } from './api'

declare global { interface Window { revivedLoginCode?: string } }

const t = (en:string,id:string) => document.documentElement.lang === 'id' ? id : en
const unavailable = t('Unavailable','Belum tersedia')
const expired = t('Open again from the launcher','Buka lagi dari launcher')
const sessionExpired = t('Session expired. Sign in again.','Sesi berakhir. Silakan masuk lagi.')
const passwordRule = t('Use 8–128 characters without control characters.','Gunakan 8–128 karakter tanpa karakter kontrol.')
const processing = t('Processing...', 'Memproses...')
const signedOutLabel = t('Not signed in','Belum masuk')
const key = 'revived.session'
type Session = { token:string; until:number; base:string }
type Credentials = { name:string; password:string }
const el = (id:string) => document.getElementById(id)!
const field = (id:string) => el(id) as HTMLInputElement
const text = (id:string,value:unknown) => {
  const valid = (typeof value === 'string' && value.length>0) || typeof value === 'number'
  el(id).textContent = valid ? String(value) : unavailable
}

function keepVisible(input:HTMLInputElement) {
  const banner = el('toast')
  if (banner.hidden) return
  const {top,right} = input.getBoundingClientRect()
  if (right <= banner.offsetLeft) return
  const safeTop = banner.offsetTop + banner.offsetHeight + 36
  if (top < safeTop) window.scrollBy({top:top-safeTop})
}

function invalid(id:string, value:string) {
  field(id).setAttribute('aria-invalid','true')
  toast(value)
  keepVisible(field(id))
}

function report(error:unknown) {
  if (error instanceof Failure && error.status===429) {
    const seconds = error.seconds
    if (Number.isSafeInteger(seconds) && seconds>0 && seconds<=86400) {
      toast(t('Too many attempts. Try again after the countdown.','Terlalu banyak percobaan. Coba lagi setelah hitung mundur selesai.'),{kind:'warning',seconds})
    } else toast(message(error),{kind:'warning'})
  } else toast(message(error))
}

function reveal(button:HTMLButtonElement, visible:boolean) {
  field(button.getAttribute('aria-controls')!).type = visible ? 'text' : 'password'
  button.setAttribute('aria-label',visible ? button.dataset.hide! : button.dataset.show!)
}

function busy(form:HTMLFormElement, pending:boolean) {
  const submit = form.querySelector<HTMLButtonElement>('button[type=submit]')!
  if (pending && !submit.disabled) submit.dataset.label = submit.textContent!
  submit.disabled = pending
  submit.textContent = pending ? processing : submit.dataset.label ?? submit.textContent
  form.querySelectorAll<HTMLButtonElement>('button[data-show]').forEach(button=>{
    button.disabled = pending
    reveal(button,false)
  })
  form.querySelectorAll('input').forEach(input=>{ input.readOnly = pending })
}

class Failure extends Error {
  constructor(readonly status:number, readonly code:string, readonly seconds:number, readonly path:string) { super() }
}
function message(error:unknown) {
  if (!(error instanceof Failure)) return t('Cannot reach the server. Try again shortly.','Server tidak bisa dihubungi. Coba lagi sebentar.')
  if (error.status>=500) return t('Server unavailable. Try again shortly.','Server tidak tersedia. Coba lagi sebentar.')
  if (error.status===429) {
    const wait = error.seconds
    if (Number.isSafeInteger(wait) && wait>0)
      return wait===1 ? t('Too many attempts. Try again in 1 second.','Terlalu banyak percobaan. Coba lagi dalam 1 detik.')
        : t('Too many attempts. Try again in '+wait+' seconds.','Terlalu banyak percobaan. Coba lagi dalam '+wait+' detik.')
    // Cross-origin responses may not expose Retry-After. Use the documented window.
    return ['auth/login','me/password','me/name','me/avatar'].includes(error.path)
      ? t('Too many attempts. Wait up to 15 minutes before trying again.','Terlalu banyak percobaan. Tunggu hingga 15 menit sebelum mencoba lagi.')
      : t('Too many attempts. Try again in 1 minute.','Terlalu banyak percobaan. Coba lagi dalam 1 menit.')
  }
  if (error.status===401) return sessionExpired
  if (error.path==='me/avatar') {
    const detail = avatarError(error.code)
    if (detail) return detail
    if (error.status===405) return t('This server does not support this photo action.','Server ini belum mendukung tindakan tersebut untuk foto profil.')
  }
  if (error.code==='PASSWORD_SETUP_REQUIRES_LAUNCHER') return t('Open Settings → Profile in Revived Connect to create your first password.','Buka Setelan → Profil di Revived Connect untuk membuat password pertama.')
  if (error.code==='HTTPS_REQUIRED') return t('Open this site over HTTPS to continue.','Buka situs ini lewat HTTPS untuk melanjutkan.')
  if (error.code==='ORIGIN_NOT_ALLOWED') return t('The server blocked this site. Contact the server admin.','Server menolak alamat situs ini. Hubungi admin server.')
  if (error.code==='INVALID_PASSWORD') return passwordRule
  if (error.code==='CURRENT_PASSWORD_REQUIRED') return t('Enter your current password.','Masukkan password saat ini.')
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

let disposeAvatar:(()=>void)|undefined
function resetPlayer() {
  disposeAvatar?.()
  disposeAvatar = undefined
  const passwordForm = el('password-form') as HTMLFormElement
  passwordForm.hidden = true
  passwordForm.onsubmit = null
  clearToast()
  document.querySelectorAll('.account [aria-invalid]').forEach(node=>node.removeAttribute('aria-invalid'))
  passwordForm.reset()
  busy(passwordForm,false)
  busy(el('login') as HTMLFormElement,false)

  field('login-password').value = ''

  el('player').hidden = el('logout').hidden = el('rename').hidden = true
  el('profile').hidden = false
  el('logout').onclick = null
  const form = el('rename') as HTMLFormElement
  form.onsubmit = null
  form.reset()
  busy(form,false)
  document.querySelectorAll('#player dd, #player-name, #player-id, #recent').forEach(node=>{
    node.textContent = node.tagName==='DD' ? '—' : ''
  })
}

function entry(reason='',success=false) {
  resetPlayer()
  el('entry').hidden = false
  text('notice',signedOutLabel)
  if (reason) {
    toast(reason,{kind:success?'success':'error',persistent:reason===sessionExpired})
    keepVisible(field('login-name'))
  }
}

async function account(signal:AbortSignal, loginCode?:string, credentials?:Credentials) {
  const form = el('rename') as HTMLFormElement
  const input = el('name') as HTMLInputElement
  const submit = form.querySelector('button')!
  let session:Session|undefined
  let timer:number|undefined
  function signedOut(reason:string,success=false) {
    clearTimeout(timer)
    session = undefined
    sessionStorage.removeItem(key)
    entry(reason,success)
  }
  const signingIn = loginCode!==undefined || !!credentials
  const saved = sessionStorage.getItem(key)
  if (loginCode===undefined && !credentials && !saved) return signedOut('')
  const base = await apiBase()
  signal.throwIfAborted()
  if (!base || !window.isSecureContext ||
      (base.protocol!=='https:' && !['localhost','127.0.0.1','[::1]'].includes(base.hostname))) {
    entry(t('A secure server connection is required.','Koneksi aman ke server diperlukan.'))
    return
  }
  async function request(path:string,method='GET',body?:object) {
    const headers = new Headers()
    if (body) headers.set('Content-Type',body instanceof Blob ? body.type : 'application/json')
    if (session) headers.set('Authorization','Bearer '+session.token)
    const timeout = AbortSignal.timeout(10000)
    const response = await fetch(new URL(path,base),{
      method,headers,body:body instanceof Blob ? body : JSON.stringify(body),cache:'no-store',credentials:'omit',
      redirect:'error',referrerPolicy:'no-referrer',
      signal:path==='auth/logout' ? timeout : AbortSignal.any([signal,timeout]),
      keepalive:path==='auth/logout'
    })
    signal.throwIfAborted()
    const data = await response.json().catch(()=>null)
    signal.throwIfAborted()
    if (!response.ok) {
      const code = data?.error?.code
      const wrongPassword = path==='me/password' && code==='INVALID_CREDENTIALS'
      if (response.status===401 && session && !wrongPassword) signedOut(sessionExpired)
      throw new Failure(response.status,code,Number(response.headers.get('Retry-After')),path)
    }
    if (data?.ok!==true) throw new Error()
    return data
  }

  if (loginCode!==undefined || credentials) {
    const value = loginCode?.trim()
    if (!credentials && (!value || value.length>128)) return signedOut(expired)
    try {
      const pending = credentials ? request('auth/login','POST',credentials) : request('auth/exchange','POST',{code:value})
      credentials = undefined
      const {session:s} = await pending
      signal.throwIfAborted()
      if (s?.token_type!=='Bearer' || typeof s.token!=='string' || !s.token.trim() ||
          !Number.isFinite(s.expires_in) || s.expires_in<=0 || !Number.isFinite(Date.parse(s.expires_at))) throw new Error()
      const until = Math.min(Date.parse(s.expires_at), Date.now()+Math.min(3600,s.expires_in)*1000)
      if (until<=Date.now()) return signedOut(sessionExpired)
      session = { token:s.token, until, base:base.href }
      sessionStorage.setItem(key,JSON.stringify(session))
    } catch (error) {
      if (signal.aborted) return
      if (error instanceof Failure && [400,401].includes(error.status)) {
        if (loginCode!==undefined) return signedOut(expired)
        return entry(t('Incorrect player name or password.','Nama pemain atau password salah.'))
      }
      // A failed handoff must not discard a valid session or display the previous player's details.
      entry()
      report(error)
      return keepVisible(field('login-name'))
    }
  } else {
    try { session = JSON.parse(saved!) } catch { return signedOut(sessionExpired) }
    if (!session || session.base!==base.href || typeof session.token!=='string' || !session.token ||
        !Number.isFinite(session.until) || session.until<=Date.now()) return signedOut(sessionExpired)
  }
  timer = window.setTimeout(()=>signedOut(sessionExpired),session.until-Date.now())
  signal.addEventListener('abort',()=>clearTimeout(timer),{once:true})
  document.addEventListener('visibilitychange',()=>{
    if (session && session.until<=Date.now()) signedOut(sessionExpired)
  },{signal})
  el('entry').hidden = true
  field('login-name').value = ''
  el('logout').hidden = false
  el('logout').onclick = async ()=>{
    const revoke = request('auth/logout','POST')
    signedOut(t('Signed out','Kamu sudah keluar'),true)
    try { await revoke } catch (error) {
      if (!signal.aborted && !(error instanceof Failure && error.status===401)) toast(t('Signed out of this tab. Server logout could not be confirmed.','Sudah keluar dari tab ini. Logout di server belum terkonfirmasi.'),{kind:'warning'})
    }
  }

  const [profile,stats] = await Promise.allSettled([request('me/profile'),request('me/stats')])
  if (!session || signal.aborted) return
  el('player').hidden = false
  el('tab-edit').hidden = el('tab-security').hidden = el('edit-link').hidden = el('identity-id').hidden = true
  selectTab(el('tab-overview'))
  const failure = [profile,stats].find(result=>result.status==='rejected')
  if (failure?.status==='rejected') report(failure.reason)
  else if (signingIn) toast(t('Signed in successfully.','Berhasil masuk.'),{kind:'success'})
  text('notice',failure?.status==='rejected' ? message(failure.reason) : t('Signed in','Sudah masuk'))
  text('recent',stats.status==='rejected'?message(stats.reason):unavailable)
  if (stats.status==='fulfilled') showStats(stats.value)
  if (profile.status==='rejected' || typeof profile.value.profile?.name!=='string') {
    el('profile').hidden = true
    text('player-name',profile.status==='rejected'?message(profile.reason):unavailable)
    return
  }

  const p = profile.value.profile
  el('tab-edit').hidden = el('edit-link').hidden = el('identity-id').hidden = false
  el('tab-security').hidden = typeof p.has_password!=='boolean'
  disposeAvatar = mountAvatar({
    base,admin:p.role==='admin',url:p.avatar_url,report,
    async save(photo) {
      const result = await request('me/avatar',photo ? 'POST' : 'DELETE',photo)
      return photo ? result.avatar.url : null
    }
  })
  if (typeof p.has_password==='boolean') {
    const editor = el('password-form') as HTMLFormElement
    const save = editor.querySelector<HTMLButtonElement>('button[type=submit]')!
    const current = field('current-password')
    const next = field('new-password')
    const confirm = field('confirm-password')
    function configure(change:boolean) {
      editor.hidden = false
      current.required = change
      current.disabled = el('current-row').hidden = !change
      busy(editor,false)
      save.textContent = change ? t('Change password','Ganti password') : t('Create password','Buat password')
      text('password-title',save.textContent)
      text('session-rule',change
        ? t('Changing it signs you out on all devices.','Setelah mengganti password, kamu akan keluar dari semua perangkat.')
        : t('Next time, sign in with your player name and password.','Selanjutnya, masuk dengan nama pemain dan password.'))
    }
    configure(p.has_password)
    editor.onsubmit = async event=>{
      event.preventDefault()
      if (!session || save.disabled) return
      if (current.required && !current.value) return invalid('current-password',t('Enter your current password.','Masukkan password saat ini.'))
      if (!/^[^\u0000-\u001f\u007f]{8,128}$/u.test(next.value)) return invalid('new-password',passwordRule)
      if (next.value!==confirm.value) return invalid('confirm-password',t('New passwords do not match.','Konfirmasi password baru tidak cocok.'))
      busy(editor,true)

      try {
        const pending = request('me/password','POST',{
          ...(current.required ? {current_password:current.value} : {}),
          new_password:next.value
        })
        editor.reset()
        const result = await pending
        if (!session || signal.aborted) return
        if (result.mode==='changed' || result.sessions_revoked==='all') {
          signedOut(t('Password changed. Sign in with your new password.','Password berhasil diganti. Masuk lagi dengan password baru.'),true)
          return
        }
        if (result.mode!=='created' || result.has_password!==true) throw new Error()
        configure(true)
        toast(t('Password created. You are still signed in.','Password berhasil dibuat. Kamu tetap masuk.'),{kind:'success'})
      } catch (error) {
        if (!session || signal.aborted) return
        if (error instanceof Failure && error.code==='INVALID_CREDENTIALS')
          invalid('current-password',t('Current password is incorrect.','Password saat ini salah.'))
        else report(error)
      } finally {
        if (!signal.aborted && session && save.disabled) busy(editor,false)
      }
    }
  }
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
    if (!/^[\u0020-\u007e\u00a0-\u00ff]{1,16}$/u.test(name)) return invalid('name',invalidName)
    busy(form,true)
    try {
      const result = await request('me/name','PATCH',{name})
      if (!session || signal.aborted) return
      if (typeof result.name!=='string') throw new Error()
      input.value = result.name
      text('player-name',result.name)
      toast(result.changed ? t('Name saved. Reconnect in PES to refresh it.','Nama tersimpan. Hubungkan ulang PES untuk memperbaruinya.') : t('Name unchanged.','Nama tetap sama.'),{kind:result.changed?'success':'warning'})
    } catch (error) {
      if (!session || signal.aborted) return
      const status = error instanceof Failure ? error.status : 0
      if (status===409 || status===400) invalid('name',status===409?t('Name already taken.','Nama sudah dipakai.'):invalidName)
      else report(error)
    } finally {
      if (!signal.aborted) busy(form,false)
    }
  }
}

function selectTab(active:HTMLElement) {
  document.querySelectorAll<HTMLElement>('#player [role=tab]').forEach(tab=>{
    const selected = tab===active
    tab.setAttribute('aria-selected',String(selected))
    tab.tabIndex = selected ? 0 : -1
    el(tab.getAttribute('aria-controls')!).hidden = !selected
  })
}

if (document.querySelector('.account')) {
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('#player [role=tab]'))
  for (const tab of tabs) {
    tab.onclick = ()=>selectTab(tab)
    tab.onkeydown = event=>{
      const visible = tabs.filter(item=>!item.hidden)
      const index = visible.indexOf(tab)
      const keys:Record<string,number> = {ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:visible.length-1}
      if (!Object.hasOwn(keys,event.key)) return
      event.preventDefault()
      const target = visible[(keys[event.key]+visible.length)%visible.length]
      selectTab(target)
      target.focus()
    }
  }
  el('edit-link').onclick = ()=>{
    const tab = el('tab-edit')
    selectTab(tab)
    tab.focus({preventScroll:true})
    tab.parentElement!.scrollIntoView({block:'start'})
  }
  let current:AbortController|undefined
  const login = el('login') as HTMLFormElement
  document.querySelectorAll<HTMLButtonElement>('.account button[data-show]').forEach(button=>{
    button.onclick = ()=>reveal(button,field(button.getAttribute('aria-controls')!).type==='password')
  })
  document.querySelectorAll('.account form').forEach(form=>{
    form.addEventListener('focusin',event=>{
      if (event.target instanceof HTMLInputElement) keepVisible(event.target)
    })
    form.addEventListener('input',event=>(event.target as HTMLInputElement).removeAttribute('aria-invalid'))
    form.addEventListener('submit',()=>{
      clearToast()
      form.querySelectorAll('[aria-invalid]').forEach(node=>node.removeAttribute('aria-invalid'))
    })
  })
  login.onsubmit = event=>{
    event.preventDefault()
    if (login.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled) return
    const name = field('login-name').value.replace(/^ +| +$/g,'')
    if (!name) return invalid('login-name',t('Enter your player name.','Masukkan nama pemain.'))
    const password = field('login-password').value
    if (!password) return invalid('login-password',t('Enter your password.','Masukkan password.'))
    if (Array.from(password).length<8) return invalid('login-password',passwordRule)
    start({name,password})
  }
  function start(credentials?:Credentials) {
    const code = window.revivedLoginCode
    delete window.revivedLoginCode
    current?.abort()
    current = new AbortController()
    const {signal} = current
    resetPlayer()
    el('entry').hidden = !credentials
    if (credentials) busy(login,true)
    el('notice').setAttribute('aria-busy','true')
    text('notice',t('Connecting account…','Menghubungkan akun…'))
    void account(signal,code,credentials).catch(error=>{
      if (!signal.aborted) { entry(); report(error) }
    }).finally(()=>{
      if (!signal.aborted) el('notice').setAttribute('aria-busy','false')
    })
  }
  window.addEventListener('revived:login',()=>start())
  window.addEventListener('pageshow',event=>{ if (event.persisted) location.reload() })
  window.addEventListener('pagehide',()=>{ current?.abort(); resetPlayer() })
  start()
}
