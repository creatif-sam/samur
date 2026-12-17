'use client'

import { appLocale } from '@/lib/i18n'
import { useTranslation } from '@/contexts/TranslationContext'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Heart } from 'lucide-react'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { toast } from 'sonner'
import { parseDateKey, toLocalDateKey } from '@/lib/dates'
import HomeRow from './HomeRow'

interface Entry {
  id: string
  entry_1: string
  entry_2: string
  entry_3: string
  date: string
}

// Three things you're thankful for today: one line on Home, written in a sheet
export default function GratitudeRow({ userId, onWaiting }: { userId: string; onWaiting: (waiting: boolean) => void }) {
  const { tr } = useTranslation()
  const supabase = createClient()
  const todayStr = toLocalDateKey(new Date())

  const [entry, setEntry] = useState<Entry | null>(null)
  const [draft, setDraft] = useState(['', '', ''])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [open, setOpen] = useState(false)
  const [history, setHistory] = useState<Entry[] | null>(null)

  useEffect(() => {
    ;(async () => {
      const { data } = await supabase.from('gratitude_entries').select('*').eq('user_id', userId).eq('date', todayStr).maybeSingle()
      if (data) {
        setEntry(data)
        setDraft([data.entry_1, data.entry_2, data.entry_3])
      }
      setLoading(false)
    })()
  }, [userId, todayStr])

  const waiting = !loading && !entry
  useEffect(() => { onWaiting(waiting) }, [waiting, onWaiting])

  async function save() {
    const [e1, e2, e3] = draft.map(s => s.trim())
    if (!e1 && !e2 && !e3) return
    setSaving(true)
    const words = { entry_1: e1, entry_2: e2, entry_3: e3 }
    const { data, error } = entry
      ? await supabase.from('gratitude_entries').update(words).eq('id', entry.id).select().single()
      : await supabase.from('gratitude_entries').insert({ user_id: userId, date: todayStr, ...words }).select().single()
    setSaving(false)
    if (error || !data) { toast.error(tr("Couldn't save. Check your connection and try again.")); return }
    setEntry(data)
    setOpen(false)
    toast.success(tr('Gratitude saved 🙏'))
  }

  async function loadHistory() {
    const { data } = await supabase
      .from('gratitude_entries')
      .select('*')
      .eq('user_id', userId)
      .neq('date', todayStr)
      .order('date', { ascending: false })
      .limit(10)
    setHistory(data ?? [])
  }

  const prompts = [
    'Something that made me smile today…',
    'Someone I\'m grateful for…',
    'A blessing I almost overlooked…',
  ]
  const first = entry && [entry.entry_1, entry.entry_2, entry.entry_3].find(Boolean)

  return (
    <>
      <HomeRow
        icon={Heart}
        title={tr('3 things you’re thankful for')}
        note={loading ? '\u00a0' : first || tr('Not written yet')}
        done={!!entry}
        onClick={() => { if (!loading) setOpen(true) }}
      />

      {open && (
        <BottomSheet onClose={() => setOpen(false)}>
          <div className="space-y-1">
            <DialogTitle className="text-xl font-bold tracking-tight">{tr('Daily Gratitude')}</DialogTitle>
            <DialogDescription>{tr('3 things you’re thankful for')}</DialogDescription>
          </div>
          <div className="space-y-3">
            {[0, 1, 2].map(i => (
              <input
                key={i}
                value={draft[i]}
                onChange={e => setDraft(d => d.map((x, j) => (j === i ? e.target.value : x)))}
                placeholder={tr(prompts[i])}
                aria-label={tr(prompts[i])}
                className="h-12 w-full rounded-2xl border border-slate-300 bg-transparent px-4 text-base outline-none placeholder:text-slate-500 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 dark:border-white/20"
              />
            ))}
          </div>
          <button
            onClick={save}
            disabled={saving || draft.every(s => !s.trim())}
            className="h-12 w-full rounded-2xl bg-indigo-700 text-base font-semibold text-white disabled:opacity-40 dark:bg-indigo-500"
          >
            {saving ? tr('Saving…') : tr('Save')}
          </button>

          {!history ? (
            <button onClick={loadHistory} className="-my-2 h-11 w-full text-sm font-medium text-slate-600 dark:text-slate-400">{tr('View past entries')}</button>
          ) : history.length === 0 ? (
            <p className="text-center text-sm text-slate-600 dark:text-slate-400">{tr('No past entries yet')}</p>
          ) : (
            <div className="space-y-4 border-t border-slate-200 pt-4 dark:border-white/10">
              {history.map(h => (
                <div key={h.id}>
                  <p className="text-sm font-semibold">{parseDateKey(h.date).toLocaleDateString(appLocale() ?? 'en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
                  {[h.entry_1, h.entry_2, h.entry_3].filter(Boolean).map((e, i) => <p key={i} className="mt-1 break-words text-[15px] text-slate-600 dark:text-slate-300">{e}</p>)}
                </div>
              ))}
            </div>
          )}
        </BottomSheet>
      )}
    </>
  )
}
