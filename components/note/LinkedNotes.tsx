'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { FileText, Loader2, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@/contexts/TranslationContext'
import { createClient } from '@/lib/supabase/client'
import { createQuickNote } from '@/lib/notes/data'
import { loadLinkedNotes, type LinkedNote } from '@/lib/notes/links'
import { timeAgo } from '@/lib/notes/recent'

// The notes about a goal or a role, in Compass, and a way to start one
export function LinkedNotes({ kind, id, canAdd = true }: { kind: 'goal' | 'role'; id: string; canAdd?: boolean }) {
  const { tr } = useTranslation()
  const router = useRouter()
  const [notes, setNotes] = useState<LinkedNote[] | null>(null)
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    let cancelled = false
    loadLinkedNotes(createClient(), kind, id).then(list => { if (!cancelled) setNotes(list) })
    return () => { cancelled = true }
  }, [kind, id])

  if (!notes || (notes.length === 0 && !canAdd)) return null

  async function add() {
    setAdding(true)
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('signed out')
      const page = await createQuickNote(supabase, user.id, kind === 'goal' ? { goal_id: id } : { role_id: id })
      router.push(`/protected/note?page=${page.id}`)
    } catch {
      toast.error(tr('Failed to create note'))
      setAdding(false)
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="text-[15px] font-bold">{tr('Notes')}</p>
        {canAdd && (
          <button onClick={add} disabled={adding} className="flex min-h-11 items-center gap-1 text-sm font-semibold text-violet-700 disabled:opacity-60 dark:text-violet-300">
            {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}{tr('New note')}
          </button>
        )}
      </div>
      {notes.length === 0 && <p className="text-sm text-muted-foreground">{kind === 'goal' ? tr('Nothing written about this goal yet.') : tr('Nothing written about this role yet.')}</p>}
      {notes.map(n => (
        <Link key={n.id} href={`/protected/note?page=${n.id}`} className="flex min-h-14 items-center gap-3 border-t border-border/60 py-2">
          <FileText className="h-[18px] w-[18px] shrink-0 text-violet-700 dark:text-violet-300" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-medium">{n.title || tr('Untitled')}</span>
            {n.preview?.trim() && <span className="block truncate text-sm text-muted-foreground">{n.preview}</span>}
          </span>
          <span className="shrink-0 text-[13px] text-muted-foreground">{timeAgo(n.updated_at ?? n.created_at)}</span>
        </Link>
      ))}
    </div>
  )
}
