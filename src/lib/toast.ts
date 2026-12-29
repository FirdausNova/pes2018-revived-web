type Kind = 'success' | 'error' | 'warning'
type Options = { kind?:Kind; persistent?:boolean; seconds?:number }
const root = document.getElementById('toast')!
const message = root.querySelector<HTMLElement>('#toast-message')!
const timer = root.querySelector<HTMLElement>('[role=timer]')!
const close = root.querySelector('button')!
const id = document.documentElement.lang==='id'
const titles = id
  ? {success:'Berhasil', error:'Gagal', warning:'Perhatian'}
  : {success:'Success', error:'Error', warning:'Attention'}
let timeout:number|undefined
let interval:number|undefined

export function clearToast() {
  clearTimeout(timeout)
  clearInterval(interval)
  root.hidden = true
  root.classList.remove('closing')
  timer.textContent = message.textContent = ''
}

function dismiss() {
  if (root.hidden || root.classList.contains('closing')) return
  clearTimeout(timeout)
  clearInterval(interval)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return clearToast()
  root.classList.add('closing')
  timeout = window.setTimeout(clearToast,170)
}

close.onclick = dismiss
document.addEventListener('keydown',event=>{
  if (event.key==='Escape' && !document.querySelector('.toggle[aria-expanded=true]')) dismiss()
})
window.addEventListener('pagehide',clearToast)

export function toast(value:string, {kind='error',persistent=false,seconds}:Options={}) {
  clearToast()
  const duration = seconds ? seconds*1000 : kind==='success' ? 4000 : 7000
  root.dataset.kind = kind
  root.querySelector('strong')!.textContent = titles[kind]
  root.querySelector<HTMLElement>('.progress')!.hidden = persistent
  root.style.setProperty('--duration',duration+'ms')
  // Restart the entrance and progress animations even for repeated validation errors.
  void root.offsetWidth
  root.hidden = false
  message.textContent = value
  if (persistent) return
  if (seconds) {
    const deadline = Date.now()+duration
    const tick = ()=>{
      const left = Math.max(0,Math.ceil((deadline-Date.now())/1000))
      timer.textContent = Math.floor(left/60)+':'+String(left%60).padStart(2,'0')
    }
    tick()
    interval = window.setInterval(tick,1000)
  }
  timeout = window.setTimeout(dismiss,duration)
}
