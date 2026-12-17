'use client'

import { useState, useEffect, useCallback } from 'react'
import { CloudOff } from 'lucide-react'
import { useTranslation } from '@/contexts/TranslationContext'
import { createClient } from '@/lib/supabase/client'
import { ThoughtBook } from '@/components/note/ThoughtBook'
import type { Notebook, PagePatch } from '@/components/note/types'
import { loadNotebooks, plainPreview } from '@/lib/notes/data'

export default function NotePage() {
  const [notebooks, setNotebooks] = useState<Notebook[]>([])
  const { tr } = useTranslation()
  const [loading, setLoading] = useState(true)
  // Nothing could be read: say so, rather than looking like there are no notes
  const [failed, setFailed] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    const supabase = createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      setFailed(true)
      setLoading(false)
      return
    }
    setUserId(user.id)
    try {
      // Titles and previews only; a note's full text loads when it's opened
      setNotebooks(await loadNotebooks(supabase, user.id))
      setFailed(false)
    } catch (err) {
      console.error('Failed to load notes', err)
      setFailed(true)
    }
    setLoading(false)
  }, [])

  // Apply a saved page edit locally instead of refetching every notebook
  const patchPage = useCallback((change: PagePatch) => {
    const patch = typeof change.content === 'string' ? { ...change, preview: plainPreview(change.content) } : change
    setNotebooks(prev => prev.map(nb => ({
      ...nb,
      sections: nb.sections.map(s => ({
        ...s,
        pages: s.pages.map(p => (p.id === patch.id ? { ...p, ...patch } : p)),
      })),
    })))
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-violet-600" />
      </div>
    )
  }

  if (failed && notebooks.length === 0) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-8 text-center">
        <CloudOff className="h-10 w-10 text-slate-400" aria-hidden />
        <h1 className="mt-4 text-lg font-bold">{tr('Your notes couldn\'t be loaded')}</h1>
        <p className="mt-1 max-w-xs text-[15px] leading-relaxed text-muted-foreground">{tr('They are safe. Check your connection and try again.')}</p>
        <button onClick={() => { setLoading(true); void loadData() }} className="mt-5 h-12 rounded-2xl bg-[#7719aa] px-6 text-[15px] font-semibold text-white dark:bg-[#7c3aed]">{tr('Try again')}</button>
      </div>
    )
  }

  return (
    <div className="pb-20">
      <ThoughtBook notebooks={notebooks} onRefresh={loadData} onPagePatched={patchPage} userId={userId} />
    </div>
  )
}
