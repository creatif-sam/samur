import { appLocale, trNow } from '@/lib/i18n'
import { parseDateKey, toLocalDateKey } from '@/lib/dates'
import type { Notebook, Page, Section } from '@/components/note/types'

// "5m ago", then the date after a week
export function timeAgo(iso: string, now = new Date()) {
  const d = new Date(iso)
  const minutes = Math.max(0, Math.floor((now.getTime() - d.getTime()) / 60_000))
  if (minutes < 1) return trNow('Just now')
  if (minutes < 60) return trNow('{n}m ago', { n: minutes })
  if (minutes < 24 * 60) return trNow('{n}h ago', { n: Math.floor(minutes / 60) })
  if (minutes < 7 * 24 * 60) return trNow('{n}d ago', { n: Math.floor(minutes / (24 * 60)) })
  return d.toLocaleDateString(appLocale(), { month: 'short', day: 'numeric', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) })
}

export const isBlankNote = (p: Pick<Page, 'title' | 'preview'>) => !p.title?.trim() && !p.preview?.trim()

export type Memory = { page: Page; section: Section; notebook: Notebook; when: string }

// Notes written on this date a month ago or in earlier years, the most recent first
export function onThisDay(notebooks: Notebook[], todayKey: string): Memory[] {
  const [y, m, d] = todayKey.split('-').map(Number)
  const key = (year: number, month: number) => {
    const k = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    return toLocalDateKey(parseDateKey(k)) === k ? k : null // no 31 November, no 29 February
  }
  const labels = new Map<string, string>()
  const monthAgo = m === 1 ? key(y - 1, 12) : key(y, m - 1)
  if (monthAgo) labels.set(monthAgo, trNow('A month ago'))
  for (let n = 1; n <= 20; n++) {
    const k = key(y - n, m)
    if (k) labels.set(k, trNow('{n} {n:year|years} ago', { n }))
  }
  const found: Memory[] = []
  for (const notebook of notebooks) for (const section of notebook.sections ?? []) for (const page of section.pages ?? []) {
    const when = labels.get(toLocalDateKey(new Date(page.created_at)))
    if (when && !isBlankNote(page)) found.push({ page, section, notebook, when })
  }
  return found.sort((a, b) => b.page.created_at.localeCompare(a.page.created_at))
}

// The words around the first match, cut in three so the match can be highlighted
export function matchSnippet(text: string | null | undefined, query: string): { before: string; match: string; after: string } | null {
  const t = text ?? ''
  const q = query.trim()
  const at = q ? t.toLowerCase().indexOf(q.toLowerCase()) : -1
  if (at < 0) return null
  let from = Math.max(0, at - 40)
  if (from > 0) from = Math.min(at, t.indexOf(' ', from) + 1 || from)
  return { before: (from > 0 ? '…' : '') + t.slice(from, at), match: t.slice(at, at + q.length), after: t.slice(at + q.length, at + q.length + 120) }
}
