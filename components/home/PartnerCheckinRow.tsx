'use client'

import { useTranslation } from '@/contexts/TranslationContext'
import HomeRow from './HomeRow'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { HeartHandshake, Loader2, Pencil, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { addDays, toLocalDateKey } from '@/lib/dates'
import { Modal } from '@/components/planner/tasks/Modal'

type Checkin = { id: string; user_id: string; week_start: string; wins: string; struggles: string; prayer: string }

const PROMPTS: { key: 'wins' | 'struggles' | 'prayer'; label: string; placeholder: string }[] = [
  { key: 'wins', label: 'Wins this week', placeholder: 'What went well? What are you thankful for?' },
  { key: 'struggles', label: 'Struggles', placeholder: 'Where did you fall short or feel stuck?' },
  { key: 'prayer', label: 'Pray for me', placeholder: 'What should your partner pray about next week?' },
]

// Monday of the current week
function weekStartKey(today: Date) {
  const key = toLocalDateKey(today)
  const offset = (today.getDay() + 6) % 7
  return addDays(key, -offset)
}

// Weekly accountability: both partners answer three prompts, then see each other's
export default function PartnerCheckinRow({ userId, onWaiting }: { userId: string | null; onWaiting: (waiting: boolean) => void }) {
  const { tr } = useTranslation()
  const supabase = createClient()
  const now = new Date()
  const week = weekStartKey(now)
  const [partnerId, setPartnerId] = useState<string | null>(null)
  const [savedName, setPartnerName] = useState('')
  const partnerName = savedName || tr('your partner')
  const [mine, setMine] = useState<Checkin | null>(null)
  const [theirs, setTheirs] = useState<Checkin | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [open, setOpen] = useState(false)
  const [viewing, setViewing] = useState(false)
  const [form, setForm] = useState({ wins: '', struggles: '', prayer: '' })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!userId) return
    ;(async () => {
      const { data: profile } = await supabase.from('profiles').select('partner_id').eq('id', userId).maybeSingle()
      const pid = profile?.partner_id ?? null
      setPartnerId(pid)
      if (!pid) return
      const [{ data, error }, { data: p }] = await Promise.all([
        supabase.from('partner_checkins').select('*').in('user_id', [userId, pid]).eq('week_start', week),
        supabase.from('profiles').select('name').eq('id', pid).maybeSingle(),
      ])
      if (error) { setUnavailable(true); return }
      if (p?.name) setPartnerName(p.name)
      const rows = (data ?? []) as Checkin[]
      setMine(rows.find(r => r.user_id === userId) ?? null)
      setTheirs(rows.find(r => r.user_id === pid) ?? null)
    })()
  }, [userId, week])

  // Only for partners. It opens on Friday, or any day once someone has shared
  const dayOfWeek = now.getDay()
  const isCheckinTime = dayOfWeek === 0 || dayOfWeek >= 5
  const isOpen = isCheckinTime || !!mine || !!theirs
  const waiting = !!userId && !!partnerId && !unavailable && isOpen && !mine
  useEffect(() => { onWaiting(waiting) }, [waiting, onWaiting])
  if (!userId || !partnerId || unavailable) return null
  const note = !isOpen ? tr('Opens Friday')
    : !mine ? (theirs ? tr('{partnerName} has shared theirs. Share yours to see it.', { partnerName }) : tr('Wins, struggles and prayer needs'))
    : theirs ? tr("Read {partnerName}'s", { partnerName }) : tr('Waiting for {partnerName}', { partnerName })

  function startEdit() {
    setForm({ wins: mine?.wins ?? '', struggles: mine?.struggles ?? '', prayer: mine?.prayer ?? '' })
    setOpen(true)
  }

  async function save() {
    if (!userId || !Object.values(form).some(v => v.trim())) return
    setSaving(true)
    const { data, error } = await supabase
      .from('partner_checkins')
      .upsert({ user_id: userId, week_start: week, ...form, updated_at: new Date().toISOString() }, { onConflict: 'user_id,week_start' })
      .select()
      .single()
    setSaving(false)
    if (error) { toast.error(error.message || tr('Couldn\'t share your check-in')); return }
    const firstTime = !mine
    setMine(data as Checkin)
    setOpen(false)
    toast.success(firstTime ? tr('Check-in shared 🤝') : tr('Check-in updated'))
    if (firstTime && partnerId) {
      fetch('/api/notifications/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUserId: partnerId,
          type: 'message',
          title: 'Weekly check-in 🤝',
          body: 'Your partner shared their weekly check-in. Share yours to see it.',
          url: '/protected',
        }),
      }).catch(() => {})
    }
  }

  return (
    <>
      <HomeRow
        icon={HeartHandshake}
        title={tr('Check-in with {partnerName}', { partnerName: savedName.split(' ')[0] || partnerName })}
        note={note}
        onClick={!isOpen ? undefined : mine && theirs ? () => setViewing(true) : startEdit}
      />

      {open && (
        <Modal onClose={() => setOpen(false)}>
          <div className="w-full max-w-md mx-auto bg-background text-foreground rounded-[28px] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <p className="text-lg font-black">{tr('Weekly check-in')}</p>
              <button onClick={() => setOpen(false)} className="p-1.5 rounded-full hover:bg-muted"><X className="w-5 h-5 text-muted-foreground" /></button>
            </div>
            {PROMPTS.map(prompt => (
              <div key={prompt.key} className="space-y-1">
                <label className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">{tr(prompt.label)}</label>
                <textarea
                  value={form[prompt.key]}
                  onChange={e => setForm(f => ({ ...f, [prompt.key]: e.target.value }))}
                  placeholder={tr(prompt.placeholder)}
                  rows={3}
                  className="w-full rounded-2xl border bg-muted/30 px-3 py-2 text-[15px] outline-none focus:ring-2 focus:ring-rose-400 resize-none"
                />
              </div>
            ))}
            <button
              onClick={save}
              disabled={saving || !Object.values(form).some(v => v.trim())}
              className="w-full rounded-2xl bg-rose-500 text-white py-3 text-sm font-bold disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}{' '}{tr('Share with')}{' '}{partnerName}
            </button>
          </div>
        </Modal>
      )}

      {viewing && theirs && (
        <Modal onClose={() => setViewing(false)}>
          <div className="w-full max-w-md mx-auto bg-background text-foreground rounded-[28px] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <p className="text-lg font-black">{tr('{partnerName}\'s week', { partnerName: partnerName })}</p>
              <button onClick={() => setViewing(false)} className="p-1.5 rounded-full hover:bg-muted"><X className="w-5 h-5 text-muted-foreground" /></button>
            </div>
            {PROMPTS.map(prompt => theirs[prompt.key]?.trim() && (
              <div key={prompt.key} className="space-y-1">
                <p className="text-[11px] font-black uppercase tracking-wider text-rose-500">{tr(prompt.label)}</p>
                <p className="text-sm whitespace-pre-wrap leading-relaxed">{theirs[prompt.key]}</p>
              </div>
            ))}
            <button onClick={() => { setViewing(false); startEdit() }} className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-border text-sm font-semibold">
              <Pencil className="w-4 h-4" />{tr('Edit my check-in')}
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
