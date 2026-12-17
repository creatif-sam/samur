'use client'

import { useEffect, useState } from 'react'
import { Check, Loader2, Target, X } from 'lucide-react'
import { useTranslation } from '@/contexts/TranslationContext'
import { createClient } from '@/lib/supabase/client'
import { loadLinkChoices, type NoteLink } from '@/lib/notes/links'

// Pick the goal or role a note is about (one at a time), from inside the full-screen editor
export function NoteLinkSheet({ current, onChoose, onClose }: { current: NoteLink | null; onChoose: (link: NoteLink | null) => void; onClose: () => void }) {
  const { tr } = useTranslation()
  const [choices, setChoices] = useState<NoteLink[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    loadLinkChoices(createClient()).then(setChoices).catch(() => setFailed(true))
  }, [])

  const group = (kind: NoteLink['kind'], label: string) => {
    const items = (choices ?? []).filter(c => c.kind === kind)
    if (!items.length) return null
    return (
      <div>
        <p className="mb-1 text-[13px] font-semibold text-muted-foreground">{label}</p>
        {items.map(c => {
          const on = current?.kind === c.kind && current.id === c.id
          return (
            <button key={c.id} onClick={() => onChoose(c)} aria-pressed={on} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-muted">
              <span className="grid w-6 shrink-0 place-items-center text-lg" aria-hidden>{c.kind === 'role' ? c.emoji ?? '🎯' : <Target className="h-[18px] w-[18px] text-violet-700 dark:text-violet-300" />}</span>
              <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-foreground">{tr(c.name)}</span>
              {on && <Check className="h-5 w-5 shrink-0 text-violet-700 dark:text-violet-300" />}
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <div className="absolute inset-0 z-[9999] flex items-end justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={tr('Link to a goal or role')} onClick={e => e.stopPropagation()} className="flex max-h-[80%] w-full max-w-lg flex-col rounded-t-3xl bg-white pt-4 shadow-2xl dark:bg-zinc-900">
        <div className="flex items-start gap-2 px-5">
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-bold text-foreground">{tr('Link to a goal or role')}</h3>
            <p className="text-sm text-muted-foreground">{tr('The note also shows there, in Compass.')}</p>
          </div>
          <button onClick={onClose} aria-label={tr('Close')} className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted"><X className="h-5 w-5" /></button>
        </div>
        <div className="space-y-4 overflow-y-auto px-5 pb-8 pt-3">
          {failed ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{tr('Couldn\'t load your goals and roles. Check your connection.')}</p>
          ) : !choices ? (
            <Loader2 className="mx-auto my-6 h-5 w-5 animate-spin text-violet-600" />
          ) : choices.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{tr('No goals or roles yet. Add some in Compass first.')}</p>
          ) : (
            <>
              {current && <button onClick={() => onChoose(null)} className="min-h-11 text-[15px] font-semibold text-rose-600">{tr('Remove the link')}</button>}
              {group('role', tr('Roles'))}
              {group('goal', tr('Goals'))}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
