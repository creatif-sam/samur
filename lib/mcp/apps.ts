// Which AI apps may be connected, checked on the approval screen. Apps register themselves
// with whatever name they like, so what counts is the address the sign-in is sent back to.

const APPS: { name: string; hosts: string[] }[] = [
  { name: 'Claude', hosts: ['claude.ai', 'claude.com'] },
  { name: 'ChatGPT', hosts: ['chatgpt.com'] },
]
// Desktop and terminal apps (Claude Code and others) receive the answer on the person's own computer
const THIS_COMPUTER = ['localhost', '127.0.0.1', '[::1]']

// name is null for an app on this computer: only its own word says what it is
export function knownApp(address: string): { name: string | null } | null {
  let url: URL
  try { url = new URL(address) } catch { return null }
  if (THIS_COMPUTER.includes(url.hostname)) return url.protocol === 'http:' || url.protocol === 'https:' ? { name: null } : null
  if (url.protocol !== 'https:') return null
  const app = APPS.find(a => a.hosts.some(h => url.hostname === h || url.hostname.endsWith(`.${h}`)))
  return app ? { name: app.name } : null
}

// Where to go after signing in: only a page of this site, never an outside address
export function safeNext(next: string | null | undefined) {
  if (!next || !next.startsWith('/')) return null
  try {
    const url = new URL(next, 'https://mastery.invalid')
    return url.origin === 'https://mastery.invalid' ? url.pathname + url.search : null
  } catch {
    return null
  }
}
