export async function json(url: URL) {
  const response = await fetch(url, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(8000) })
  if (!response.ok) throw new Error('Unavailable')
  return response.json()
}

export async function apiBase() {
  const config = await json(new URL('/config.json', location.origin))
  if (typeof config?.apiBaseUrl !== 'string' || !config.apiBaseUrl.trim()) return
  const base = new URL(config.apiBaseUrl, location.origin)
  if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) return
  base.pathname = base.pathname.replace(/\/+$/, '') + '/'
  return base
}
