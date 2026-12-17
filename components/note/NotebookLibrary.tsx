'use client'

import { trNow } from '@/lib/i18n'
import { useTranslation } from '@/contexts/TranslationContext'
import { HelpTip } from '@/components/ui/help-tip'
import { Search, Grid, List, X, Pin, PinOff, Pencil, Plus, Trash2, Users, Loader2, ChevronRight, History, MoreVertical } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { searchPages } from '@/lib/notes/data'
import { matchSnippet, onThisDay } from '@/lib/notes/recent'
import { kindLabel, kindsInUse, noteKind, type NoteKind } from '@/lib/notes/kinds'
import { toLocalDateKey } from '@/lib/dates'
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { RecentPagesGrid } from './RecentPagesGrid'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Notebook, Page, Section } from './types'

// What the library is showing, kept while a note is open
export type LibraryView = { mode: 'recent' | 'notebooks'; kind: NoteKind | 'all' }

// A short list of notebooks doesn't need its own search
const FILTER_FROM = 9

const chip = (on: boolean) => `h-11 shrink-0 rounded-full px-4 text-[15px] font-medium ${on ? 'bg-[#7719aa] text-white dark:bg-[#7c3aed]' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'}`

type NotebookLibraryProps = {
  notebooks: Notebook[]
  view: LibraryView
  onView: (view: LibraryView) => void
  onSelect: (nb: Notebook) => void
  onAdd: () => void
  onDelete: (nb: Notebook) => void
  onRename: (nb: Notebook) => void
  onTogglePin: (nb: Notebook) => void
  onSelectPage: (page: Page, section: Section, notebook: Notebook) => void
  onQuickAdd: () => void
  onPageActions: (page: Page, section: Section, notebook: Notebook) => void
  // Notes your partner shared with you (read-only)
  sharedWithMe?: Page[]
  partnerName?: string | null
  onOpenShared?: (page: Page) => void
  // Missing until the trash migration is run
  onOpenTrash?: () => void
}

function noteCount(nb: Notebook) {
  return (nb.sections ?? []).reduce((sum, s) => sum + (s.pages?.length ?? 0), 0)
}

export function NotebookLibrary({ notebooks, view, onView, onSelect, onAdd, onDelete, onRename, onTogglePin, onSelectPage, onQuickAdd, onPageActions, sharedWithMe = [], partnerName, onOpenShared, onOpenTrash }: NotebookLibraryProps) {
  const { tr } = useTranslation()
  const [query, setQuery] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [actionNotebook, setActionNotebook] = useState<Notebook | null>(null)

  // All, or only the notes of one kind. A kind whose last note is gone falls back to All.
  const kinds = useMemo(() => kindsInUse(notebooks), [notebooks])
  const kind = kinds.some(k => k.id === view.kind) ? view.kind : 'all'
  const shownNotebooks = useMemo(() => (kind === 'all' ? notebooks : notebooks.filter(nb => noteKind(nb) === kind)), [notebooks, kind])

  const sortedNotebooks = useMemo(
    () =>
      [...notebooks].sort((a, b) =>
        a.title.localeCompare(b.title, undefined, {
          sensitivity: 'base',
        })
      ),
    [notebooks]
  )

  const filtered = useMemo(
    () =>
      sortedNotebooks.filter(n =>
        tr(n.title).toLowerCase().includes(query.trim().toLowerCase())
      ),
    [query, sortedNotebooks, tr]
  )

  // Pinned notebooks first, each group alphabetical
  const orderedFiltered = useMemo(
    () => [...filtered.filter(nb => nb.pinned), ...filtered.filter(nb => !nb.pinned)],
    [filtered]
  )

  function handleRenameFromActions() {
    if (!actionNotebook) return
    onRename(actionNotebook)
    setActionNotebook(null)
  }

  function handleDeleteFromActions() {
    if (!actionNotebook) return
    onDelete(actionNotebook)
    setActionNotebook(null)
  }

  function handlePinFromActions() {
    if (!actionNotebook) return
    onTogglePin(actionNotebook)
    setActionNotebook(null)
  }

  // Full-text search runs on the server, so notes don't all have to be downloaded
  const [searchHits, setSearchHits] = useState<Page[]>([])
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    const q = searchQuery.trim()
    if (!q) { setSearchHits([]); return }
    setSearching(true)
    const timer = setTimeout(async () => {
      try {
        setSearchHits(await searchPages(createClient(), q))
      } catch {
        setSearchHits([])
      } finally {
        setSearching(false)
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [searchQuery])

  // Where each section lives, to label results and open them
  const sectionIndex = useMemo(() => {
    const map = new Map<string, { section: Section; notebook: Notebook }>()
    notebooks.forEach(notebook => notebook.sections?.forEach(section => map.set(section.id, { section, notebook })))
    return map
  }, [notebooks])

  const searchResults = useMemo(() => {
    return searchHits.map(page => {
      const owner = sectionIndex.get(page.section_id)
      const preview = (page.preview ?? '').trim()
      return { page, owner, matchedText: preview || trNow('Empty note'), snippet: matchSnippet(page.search_text, searchQuery) }
    })
  }, [searchHits, sectionIndex, searchQuery])

  // Written on this date a month or some years ago
  const todayKey = toLocalDateKey(new Date())
  const memory = useMemo(() => onThisDay(notebooks, todayKey)[0] ?? null, [notebooks, todayKey])

  const pinnedNotes = useMemo(() => {
    const out: { page: Page; section: Section; notebook: Notebook }[] = []
    notebooks.forEach(notebook => notebook.sections?.forEach(section => section.pages?.forEach(page => {
      if (page.pinned) out.push({ page, section, notebook })
    })))
    return out
  }, [notebooks])

  return (
    <>
      <header className="sticky top-16 z-20 flex items-center justify-between gap-3 bg-white/95 px-4 py-3 backdrop-blur-xl dark:bg-[#0f172a]/95">
        <div className="flex min-w-0 items-center gap-1">
          <h2 className="text-[28px] font-bold leading-tight tracking-tight text-[#7719aa] dark:text-[#a78bfa]">{tr('Notes')}</h2>
          <HelpTip topic="notes.library" align="left" />
        </div>
        <button onClick={onQuickAdd} className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-[#7719aa] pl-3.5 pr-[18px] text-[15px] font-semibold text-white active:scale-95 dark:bg-[#7c3aed]">
          <Plus className="h-5 w-5" aria-hidden />
          {tr('New note')}
        </button>
      </header>

      <div className="px-4 pb-1 pt-1">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-500 dark:text-slate-400" aria-hidden />
          <input
            type="text"
            placeholder={tr('Search all notes...')}
            aria-label={tr('Search all notes...')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-11 text-base placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-violet-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-400"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery('')} aria-label={tr('Clear search')} className="absolute right-0 top-0 grid h-12 w-11 place-items-center text-slate-500 dark:text-slate-400">
              <X className="h-[18px] w-[18px]" />
            </button>
          )}
        </div>

        {!searchQuery && (
          <div className="mt-3 flex gap-2">
            {([['recent', 'Recent Pages', Grid], ['notebooks', 'Notebooks', List]] as const).map(([mode, label, Icon]) => (
              <button
                key={mode}
                onClick={() => onView({ ...view, mode })}
                aria-pressed={view.mode === mode}
                className={`flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl border px-2 text-[15px] font-semibold ${view.mode === mode ? 'border-transparent bg-[#7719aa] text-white dark:bg-[#7c3aed]' : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'}`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0 max-[359px]:hidden" aria-hidden />
                <span className="truncate">{tr(label)}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <main className="flex-grow pb-24">
        {searchQuery ? (
          // Search Results View
          <div className="px-4 py-4">
            <p className="mb-3 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
              {searching ? <><Loader2 className="h-4 w-4 animate-spin" />{' '}{tr('Searching…')}</> : tr('{searchResultsCount} {searchResultsCount:result|results} found', { searchResultsCount: searchResults.length })}
            </p>

            {!searching && searchResults.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-slate-500 dark:text-slate-400">
                <Search className="mb-3 h-11 w-11 opacity-40" aria-hidden />
                <p className="text-base font-medium">{tr('No matching notes')}</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {searchResults.map(({ page, owner, matchedText, snippet }, index) => (
                  <button
                    key={`${page.id}-${index}`}
                    onClick={() => (owner ? onSelectPage(page, owner.section, owner.notebook) : onOpenShared?.(page))}
                    className="w-full rounded-2xl border border-slate-200 bg-white p-3.5 text-left active:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:active:bg-slate-800"
                  >
                    <span className="flex items-center gap-2 text-[13px] text-slate-500 dark:text-slate-400">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: owner?.notebook.color || '#94a3b8' }} />
                      {owner ? `${tr(owner.notebook.title)} / ${tr(owner.section.title)}` : <><Users className="h-3.5 w-3.5" aria-hidden />{' '}{tr('Shared by')}{' '}{partnerName || tr('partner')}</>}
                    </span>
                    <span className="mt-1 block text-base font-semibold text-slate-900 dark:text-white">{page.title || tr('Untitled')}</span>
                    <span className="mt-0.5 line-clamp-2 text-sm text-slate-600 dark:text-slate-400">
                      {snippet ? <>{snippet.before}<mark className="rounded bg-yellow-200 px-0.5 text-slate-900">{snippet.match}</mark>{snippet.after}</> : matchedText}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : view.mode === 'recent' ? (
          <>
          {kinds.length > 1 && (
            <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pt-2" role="group" aria-label={tr('Show')}>
              <button onClick={() => onView({ ...view, kind: 'all' })} aria-pressed={kind === 'all'} className={chip(kind === 'all')}>{tr('All')}</button>
              {kinds.map(k => (
                <button key={k.id} onClick={() => onView({ ...view, kind: k.id })} aria-pressed={kind === k.id} className={chip(kind === k.id)}>{kindLabel(k)}</button>
              ))}
            </div>
          )}
          {kind === 'all' && memory && (
            <button
              onClick={() => onSelectPage(memory.page, memory.section, memory.notebook)}
              className="mx-4 mt-4 flex w-[calc(100%-2rem)] items-center gap-3 rounded-2xl bg-violet-50 p-3.5 text-left dark:bg-violet-500/10"
            >
              <History className="h-5 w-5 shrink-0 text-violet-700 dark:text-violet-300" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-sm text-slate-600 dark:text-slate-400">{tr('On this day')} · {memory.when}</span>
                <span className="block truncate text-base font-semibold text-slate-900 dark:text-slate-100">{memory.page.title || memory.page.preview}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
            </button>
          )}
          {kind === 'all' && pinnedNotes.length > 0 && (
            <div className="pt-4">
              <p className="mb-2 px-4 text-[15px] font-semibold text-slate-700 dark:text-slate-300">{tr('Pinned notes')}</p>
              <div className="no-scrollbar flex gap-2.5 overflow-x-auto px-4 pb-1">
                {pinnedNotes.map(({ page, section, notebook }) => (
                  <div key={page.id} onContextMenu={e => { e.preventDefault(); onPageActions(page, section, notebook) }} className="relative w-44 shrink-0 rounded-2xl border border-violet-200 bg-violet-50/60 dark:border-violet-900/50 dark:bg-violet-950/20">
                    <button onClick={() => onSelectPage(page, section, notebook)} className="h-full w-full p-3.5 text-left">
                      <span className="block truncate pr-6 text-[15px] font-semibold text-slate-900 dark:text-slate-100">{page.title || tr('Untitled')}</span>
                      <span className="mt-0.5 line-clamp-2 text-sm leading-snug text-slate-600 dark:text-slate-400">{page.preview?.trim() || tr(notebook.title)}</span>
                    </button>
                    <button onClick={() => onPageActions(page, section, notebook)} aria-label={tr('Options for {title}', { title: page.title || tr('Untitled') })} className="absolute right-0 top-0.5 grid h-11 w-10 place-items-center text-slate-500 dark:text-slate-400">
                      <MoreVertical className="h-[18px] w-[18px]" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
          {kind === 'all' && sharedWithMe.length > 0 && (
            <div className="pt-4">
              <p className="mb-2 px-4 text-[15px] font-semibold text-slate-700 dark:text-slate-300">
                {tr('Shared with you')}{partnerName ? tr(' by {partnerName}', { partnerName: partnerName }) : ''}
              </p>
              <div className="no-scrollbar flex gap-2.5 overflow-x-auto px-4 pb-1">
                {sharedWithMe.map(page => (
                  <button
                    key={page.id}
                    onClick={() => onOpenShared?.(page)}
                    className="w-44 shrink-0 rounded-2xl border border-rose-200 bg-rose-50/60 p-3.5 text-left dark:border-rose-900/40 dark:bg-rose-950/20"
                  >
                    <span className="block truncate text-[15px] font-semibold text-slate-900 dark:text-slate-100">{page.title || tr('Untitled')}</span>
                    <span className="mt-0.5 line-clamp-2 text-sm leading-snug text-slate-600 dark:text-slate-400">{page.preview?.trim() || tr('Open to read')}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <RecentPagesGrid notebooks={shownNotebooks} hidePinned={kind === 'all'} onSelectPage={onSelectPage} onActions={onPageActions} />
          </>
        ) : (
          <div className="divide-y divide-slate-100 px-4 pt-2 dark:divide-slate-800">
            {notebooks.length >= FILTER_FROM && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-1 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-500 dark:text-slate-400" aria-hidden />
                <input placeholder={tr('Find a notebook')} aria-label={tr('Find a notebook')} className="h-12 w-full bg-transparent pl-9 text-base placeholder:text-slate-500 focus:outline-none dark:text-white dark:placeholder:text-slate-400" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
            )}
            <button onClick={onAdd} className="flex min-h-[60px] w-full items-center gap-3.5 text-left text-base font-semibold text-[#7719aa] dark:text-[#a78bfa]">
              <span className="grid w-11 place-items-center"><Plus className="h-6 w-6" aria-hidden /></span>
              {tr('New notebook')}
            </button>
            {orderedFiltered.map(nb => (
              <div key={nb.id} onContextMenu={(e) => { e.preventDefault(); setActionNotebook(nb) }} className="relative flex items-center">
                <button onClick={() => onSelect(nb)} className="flex min-h-[72px] min-w-0 flex-1 items-center gap-3.5 py-2.5 text-left active:bg-slate-50 dark:active:bg-slate-900">
                  <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-slate-100 text-xl dark:bg-slate-800">
                    {nb.emoji || '📓'}
                    <span className="absolute inset-y-0 left-0 w-1 rounded-l-xl" style={{ backgroundColor: nb.color || '#7719aa' }} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-[17px] font-semibold text-slate-900 dark:text-slate-100">
                      <span className="truncate">{tr(nb.title)}</span>
                      {nb.pinned && <Pin className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400" aria-label={tr('Pinned')} />}
                    </span>
                    <span className="mt-0.5 block text-sm text-slate-600 dark:text-slate-400">{tr('{value} {value:section|sections} · {noteCount} {noteCount:note|notes}', { value: nb.sections?.length || 0, noteCount: noteCount(nb) })}</span>
                  </span>
                </button>
                <button onClick={() => setActionNotebook(nb)} aria-label={tr('Options for {title}', { title: tr(nb.title) })} className="-mr-2 grid h-11 w-11 shrink-0 place-items-center text-slate-500 dark:text-slate-400">
                  <MoreVertical className="h-5 w-5" />
                </button>
              </div>
            ))}
            {orderedFiltered.length === 0 && query.trim() && <p className="py-8 text-center text-[15px] text-slate-600 dark:text-slate-400">{tr('No notebook with that name')}</p>}
            {onOpenTrash && (
              <button onClick={onOpenTrash} className="flex min-h-[60px] w-full items-center gap-3.5 text-left text-base font-medium text-slate-700 dark:text-slate-300">
                <span className="grid w-11 place-items-center"><Trash2 className="h-5 w-5" aria-hidden /></span>
                {tr('Trash')}
                <ChevronRight className="ml-auto h-4 w-4 text-slate-500" aria-hidden />
              </button>
            )}
          </div>
        )}
      </main>

      <Dialog open={!!actionNotebook} onOpenChange={() => setActionNotebook(null)}>
        <DialogContent className="max-w-[320px] rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-center">
              {tr(actionNotebook?.title ?? '')}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-2">
            <Button
              variant="outline"
              className="h-12 w-full justify-start gap-2 text-[15px]"
              onClick={handlePinFromActions}
            >
              {actionNotebook?.pinned ? (
                <>
                  <PinOff className="w-4 h-4" />{' '}{tr('Unpin')}
                </>
              ) : (
                <>
                  <Pin className="w-4 h-4" />{' '}{tr('Pin notebook')}
                </>
              )}
            </Button>

            <Button
              variant="outline"
              className="h-12 w-full justify-start gap-2 text-[15px]"
              onClick={handleRenameFromActions}
            >
              <Pencil className="w-4 h-4" />{' '}{tr('Rename')}
            </Button>

            <Button
              variant="outline"
              className="h-12 w-full justify-start gap-2 text-[15px] text-red-600 hover:text-red-700"
              onClick={handleDeleteFromActions}
            >
              <Trash2 className="w-4 h-4" />{' '}{tr('Delete')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}