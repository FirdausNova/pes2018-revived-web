import { startHome } from './home'
const id = document.documentElement.lang === 'id'

async function json(url: URL) {
  const response = await fetch(url, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(8000) })
  if (!response.ok) throw new Error('Unavailable')
  return response.json()
}

async function load(root: HTMLElement) {
  const config = await json(new URL('/config.json', location.origin))
  if (typeof config?.apiBaseUrl !== 'string' || !config.apiBaseUrl.trim()) return
  const base = new URL(config.apiBaseUrl, location.origin)
  if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) return
  const endpoint = root.dataset.api
  if (endpoint !== 'status' && endpoint !== 'launcher') return
  if (endpoint === 'status') return startHome(root, base, json)
  base.pathname = base.pathname.replace(/\/+$/, '') + '/' + endpoint
  const data = await json(base)
  if (data?.ok !== true) return
  function show(field: string, text: string) {
    root.querySelector<HTMLElement>('[data-field="' + field + '"]')!.textContent = text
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
  const link = root.querySelector<HTMLAnchorElement>('[data-download]')!
  link.href = url.href
  link.hidden = false
}
const root = document.querySelector<HTMLElement>('[data-api]')
if (root) void load(root).catch(() => { /* Keep the localized unavailable state. */ })

