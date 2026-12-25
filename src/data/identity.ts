type IdentityKind = 'user' | 'club' | 'footballer'

export function placeholder(kind: IdentityKind, name: string) {
  const badge = document.createElement('span')
  badge.className = 'identity-mark identity-' + kind
  badge.setAttribute('aria-hidden', 'true')
  if (kind === 'user') {
    const words = name.trim().split(/\s+/)
    const initials = words.length > 1 ? [words[0], words[words.length - 1]] : [words[0]]
    badge.textContent = initials.map(word => Array.from(word)[0]).join('').toUpperCase()
  }
  return badge
}
