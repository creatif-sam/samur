'use client'

import { useEffect, useState } from 'react'
import { Check, Play } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@/contexts/TranslationContext'
import { WatchDialog } from '@/components/library/WeeklyVideos'
import { createClient } from '@/lib/supabase/client'
import { loadDayVideos, setVideoWatched, thumbnailUrl, type WeekVideo } from '@/lib/read/videos'

// Today's video from Library › Feed: tap it to watch it here. Nothing shows on a day without one.
export default function VideoOfTheDay({ userId, today }: { userId: string; today: string }) {
  const { tr } = useTranslation()
  const supabase = createClient()
  const [videos, setVideos] = useState<WeekVideo[]>([])
  const [partner, setPartner] = useState<string | null>(null)
  const [playingId, setPlayingId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    ;(async () => {
      try {
        const { data: me } = await supabase.from('profiles').select('partner_id').eq('id', userId).maybeSingle()
        const partnerId: string | null = me?.partner_id ?? null
        const [list, { data: p }] = await Promise.all([
          loadDayVideos(supabase, userId, partnerId, today),
          partnerId ? supabase.from('profiles').select('name').eq('id', partnerId).maybeSingle() : { data: null },
        ])
        if (cancelled) return
        setPartner(partnerId ? p?.name || tr('Partner') : null)
        setVideos(list)
      } catch (err) {
        console.error('Failed to load the video of the day', err)
      }
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, today])

  if (videos.length === 0) return null

  const playing = videos.find(v => v.id === playingId) ?? null
  const about = (v: WeekVideo) =>
    (v.mine ? tr('Planned by you') : tr('Planned by {name}', { name: partner ?? tr('Partner') })) + (v.channel ? ` · ${v.channel}` : '')

  async function toggleWatched(v: WeekVideo) {
    const mark = (watchedByMe: boolean) => setVideos(list => list.map(x => (x.id === v.id ? { ...x, watchedByMe } : x)))
    setBusy(true)
    mark(!v.watchedByMe)
    try {
      await setVideoWatched(supabase, v.id, userId!, !v.watchedByMe)
    } catch {
      mark(v.watchedByMe)
      toast.error(tr("Couldn't save. Check your connection and try again."))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <h2 className="mb-2 text-xl font-bold tracking-tight">{tr('{n:Video|Videos} of the day', { n: videos.length })}</h2>
      {videos.map(v => (
        <button
          key={v.id}
          onClick={() => setPlayingId(v.id)}
          aria-label={tr('Play {title}', { title: v.title || tr('YouTube video') }) + (v.watchedByMe ? `, ${tr('Watched')}` : '')}
          className="flex w-full items-center gap-3.5 border-t border-slate-200 py-3 text-left dark:border-white/10"
        >
          <span className="relative aspect-video w-[132px] shrink-0 overflow-hidden rounded-xl bg-zinc-900">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={thumbnailUrl(v.youtube_id)} alt="" className="h-full w-full object-cover" />
            <span className="absolute left-1/2 top-1/2 grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-indigo-800 shadow">
              <Play className="ml-0.5 h-4 w-4 fill-current" />
            </span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-base font-medium leading-snug">{v.title || tr('YouTube video')}</span>
            {v.watchedByMe
              ? <span className="mt-0.5 flex items-center gap-1 text-sm font-semibold text-emerald-700 dark:text-emerald-400"><Check className="h-4 w-4" strokeWidth={2.5} />{tr('Watched')}</span>
              : <span className="mt-0.5 block truncate text-sm text-slate-600 dark:text-slate-400">{about(v)}</span>}
          </span>
        </button>
      ))}

      <WatchDialog
        video={playing}
        onClose={() => setPlayingId(null)}
        subtitle={playing ? about(playing) : ''}
        partner={partner}
        busy={busy}
        onToggle={() => playing && toggleWatched(playing)}
      />
    </section>
  )
}
