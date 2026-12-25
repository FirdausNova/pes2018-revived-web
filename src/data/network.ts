const domains = [
  'pes18-pc-gate.cs.konami.net',
  'pes18-pc-stun.cs.konami.net',
  'ntl.service.konami.net',
  'ntljp.service.konami.net',
  'ntleu.service.konami.net',
  'ntlus.service.konami.net',
  'info.service.konami.net',
  'pes18-trial.cs.konami.net'
]

export function ipv4Error(value: string, allowLocal: boolean) {
  const parts = value.split('.')
  if (parts.length !== 4 || parts.some(p => !/^(0|[1-9]\d{0,2})$/.test(p) || Number(p) > 255)) return 'invalid'
  if (parts[0] === '127' && !(allowLocal && value === '127.0.0.1')) return 'local'
  if (Number(parts[0]) === 0 || Number(parts[0]) >= 224) return 'invalid'
  return null
}

export function hostsEntries(ip: string) {
  return domains.map(domain => ip + ' ' + domain).join('\n')
}
