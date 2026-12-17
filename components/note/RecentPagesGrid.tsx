'use client'

import { useTranslation } from '@/contexts/TranslationContext'
import { FileText, MoreVertical, Pin } from 'lucide-react'
import { plainPreview } from '@/lib/notes/data'
import { timeAgo } from '@/lib/notes/recent'
import { pageSortTime, type Notebook, type Page, type Section } from './types'

type Open = (page: Page, section: Section, notebook: Notebook) => void

interface RecentPagesGridProps {
  notebooks: Notebook[]
  onSelectPage: Open
  // Pinned notes are already shown above
  hidePinned?: boolean
  // Pin, move or delete
  onActions?: Open
}

export function RecentPagesGrid({ notebooks, hidePinned = false, onSelectPage, onActions }: RecentPagesGridProps) {
  const { tr } = useTranslation()
  // Most recently edited first
  const all = notebooks
    .flatMap(notebook => (notebook.sections ?? []).flatMap(section => (section.pages ?? []).map(page => ({ page, section, notebook }))))

  const recentPages = all
    .filter(({ page }) => !hidePinned || !page.pinned)
    .sort((a, b) => pageSortTime(b.page) - pageSortTime(a.page))
    .slice(0, 60)

  if (all.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center px-8 py-16 text-center text-slate-500 dark:text-slate-400">
        <FileText className="mb-3 h-11 w-11 opacity-40" aria-hidden />
        <p className="text-[17px] font-semibold text-slate-700 dark:text-slate-200">{tr('No notes yet')}</p>
        <p className="mt-1 text-[15px]">{tr('Tap “New note” to write your first one.')}</p>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-2 gap-3 px-4 pt-4">
      {recentPages.map(({ page, section, notebook }) => {
        const title = page.title || tr('Untitled')
        return (
          <div
            key={page.id}
            onContextMenu={e => { if (onActions) { e.preventDefault(); onActions(page, section, notebook) } }}
            className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="h-1" style={{ backgroundColor: notebook.color || '#7719aa' }} />
            <button onClick={() => onSelectPage(page, section, notebook)} className="flex h-full w-full flex-col p-3.5 pb-4 text-left active:bg-slate-50 dark:active:bg-slate-800">
              <span className="line-clamp-2 pr-6 text-[15px] font-semibold leading-snug text-slate-900 dark:text-slate-100">
                {page.pinned && <Pin className="mr-1 inline h-3.5 w-3.5 text-[#7719aa] dark:text-[#a78bfa]" aria-label={tr('Pinned')} />}
                {title}
              </span>
              <span className="mt-1 line-clamp-3 text-sm leading-snug text-slate-600 dark:text-slate-400">
                {page.preview?.trim() || plainPreview(page.content) || tr('Empty note')}
              </span>
              <span className="mt-2.5 flex gap-1 text-[13px] text-slate-500 dark:text-slate-400">
                <span className="truncate">{tr(notebook.title)}</span>
                <span className="shrink-0">· {timeAgo(page.updated_at ?? page.created_at)}</span>
              </span>
            </button>
            {onActions && (
              <button
                onClick={() => onActions(page, section, notebook)}
                aria-label={tr('Options for {title}', { title })}
                className="absolute right-0 top-1 grid h-11 w-10 place-items-center text-slate-500 dark:text-slate-400"
              >
                <MoreVertical className="h-[18px] w-[18px]" />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
