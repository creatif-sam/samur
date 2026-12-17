'use client'

import { useEffect, useState } from 'react'
import { ArrowLeft, Book, FileText, Layers, Loader2, RotateCcw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@/contexts/TranslationContext'
import { createClient } from '@/lib/supabase/client'
import { daysLeft, deleteForGood, loadTrash, restoreNote, type TrashItem } from '@/lib/notes/trash'

const ICON = { page: FileText, section: Layers, notebook: Book }

// Notes › Trash: what you deleted in the last 30 days, to bring back or delete for good
export function TrashView({ onClose, onRestored }: { onClose: () => void; onRestored: () => Promise<void> }) {
  const { tr } = useTranslation()
  const [supabase] = useState(createClient)
  const [items, setItems] = useState<TrashItem[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  // The item (or "all") waiting for a second tap before it goes for good
  const [sure, setSure] = useState<string | null>(null)

  const load = () => {
    setFailed(false)
    loadTrash(supabase).then(setItems).catch(() => setFailed(true))
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [])

  async function restore(item: TrashItem) {
    setBusy(item.id)
    try {
      await restoreNote(supabase, item.item_id)
      setItems(list => (list ?? []).filter(i => i.id !== item.id))
      toast.success(tr('“{title}” is back', { title: tr(item.title) || tr('Untitled') }))
      await onRestored()
    } catch {
      toast.error(tr('Couldn\'t bring it back. It is still in the Trash.'))
    } finally {
      setBusy(null)
    }
  }

  async function remove(key: string, ids: string[]) {
    if (sure !== key) { setSure(key); return }
    setSure(null)
    setBusy(key)
    try {
      await deleteForGood(supabase, ids)
      setItems(list => (list ?? []).filter(i => !ids.includes(i.id)))
    } catch {
      toast.error(tr('Couldn\'t delete it. Check your connection and try again.'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-white dark:bg-[#0f172a]">
      <div className="mx-auto max-w-2xl px-5 pb-16">
        <div className="flex h-16 items-center gap-2">
          <button onClick={onClose} aria-label={tr('Back')} className="-ml-2 grid h-11 w-11 place-items-center rounded-full hover:bg-muted"><ArrowLeft className="h-5 w-5" /></button>
          <h1 className="flex-1 text-xl font-bold">{tr('Trash')}</h1>
          {!!items?.length && (
            <button onClick={() => remove('all', items.map(i => i.id))} disabled={!!busy} className={`h-11 rounded-full px-4 text-sm font-semibold disabled:opacity-60 ${sure === 'all' ? 'bg-rose-600 text-white' : 'text-rose-600'}`}>
              {sure === 'all' ? tr('Tap again: gone for good') : tr('Empty the Trash')}
            </button>
          )}
        </div>
        <p className="pb-4 text-[15px] leading-relaxed text-muted-foreground">{tr('What you delete stays here for 30 days. Then it is gone for good.')}</p>

        {failed ? (
          <div className="py-16 text-center">
            <p className="text-[15px] text-muted-foreground">{tr('Couldn\'t open the Trash. Check your connection.')}</p>
            <button onClick={load} className="mt-3 h-11 rounded-full bg-muted px-5 text-sm font-semibold">{tr('Try again')}</button>
          </div>
        ) : !items ? (
          <Loader2 className="mx-auto mt-16 h-6 w-6 animate-spin text-violet-600" />
        ) : items.length === 0 ? (
          <div className="py-20 text-center text-muted-foreground"><Trash2 className="mx-auto h-9 w-9 opacity-50" aria-hidden /><p className="mt-3 text-[15px]">{tr('The Trash is empty')}</p></div>
        ) : (
          <ul>
            {items.map(item => {
              const Icon = ICON[item.kind]
              const left = daysLeft(item)
              return (
                <li key={item.id} className="border-t border-border/70 py-3.5">
                  <div className="flex gap-3.5">
                    <Icon className="mt-0.5 h-5 w-5 shrink-0 text-violet-700 dark:text-violet-300" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-semibold">{tr(item.title) || tr('Untitled')}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {item.kind === 'page' ? item.preview || item.place : tr('{kind} with {n} {n:note|notes}', { kind: item.kind === 'section' ? tr('Section') : tr('Notebook'), n: item.note_count })}
                      </p>
                      <p className="mt-0.5 text-[13px] text-muted-foreground">{tr('{n} {n:day|days} left', { n: left })}</p>
                      <div className="mt-2 flex gap-2">
                        <button onClick={() => restore(item)} disabled={!!busy} className="flex h-11 items-center gap-1.5 rounded-full bg-violet-100 px-4 text-sm font-semibold text-violet-800 disabled:opacity-60 dark:bg-violet-500/15 dark:text-violet-200">
                          {busy === item.id && sure !== item.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}{tr('Bring back')}
                        </button>
                        <button onClick={() => remove(item.id, [item.id])} disabled={!!busy} className={`h-11 rounded-full px-4 text-sm font-semibold disabled:opacity-60 ${sure === item.id ? 'bg-rose-600 text-white' : 'text-rose-600'}`}>
                          {sure === item.id ? tr('Tap again: gone for good') : tr('Delete for good')}
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
