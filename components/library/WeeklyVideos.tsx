'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, ExternalLink, Loader2, Play, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@/contexts/TranslationContext'
import { createClient } from '@/lib/supabase/client'
import { appLocale } from '@/lib/i18n'
import { addDays, parseDateKey, toLocalDateKey } from '@/lib/dates'
import { weekLabel, weekStart } from '@/lib/roles'
import { cn } from '@/lib/utils'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import {
  embedUrl, featuredVideo, loadWeekVideos, planVideo, removeVideo, setVideoWatched, thumbnailUrl, watchUrl, youtubeId,
  type WeekVideo, type WeekVideos,
} from '@/lib/read/videos'

interface Props {
  userId: string
  partner: { id: string; name: string | null } | null
  // Skips loading; used to preview the section
  seed?: WeekVideos
}

// Library › Feed › Watch this week: today's video big, the rest of the week in a row you
// swipe, and whether each of you has watched it. Tap a thumbnail to watch it here.
export default function WeeklyVideos({ userId, partner, seed }: Props) {
  const { tr } = useTranslation()
  const supabase = useMemo(() => createClient(), [])
  const [data, setData] = useState<WeekVideos | null>(seed ?? null)
  const [failed, setFailed] = useState(false)
  const [playing, setPlaying] = useState<WeekVideo | null>(null)
  const [planning, setPlanning] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)

  // Only rendered on the client, after the Feed loads, so reading the clock here is safe
  const todayKey = toLocalDateKey(new Date())
  const weekKey = weekStart(todayKey)
  const partnerName = partner?.name || tr('Partner')

  const load = useCallback(async () => {
    try {
      setData(await loadWeekVideos(supabase, userId, partner?.id ?? null, weekKey))
      setFailed(false)
    } catch (err) {
      console.error('Failed to load the week videos', err)
      setFailed(true)
    }
  }, [supabase, userId, partner?.id, weekKey])

  useEffect(() => { if (!seed) load() }, [load, seed])

  const dayLabel = (day: string) => {
    if (day === todayKey) return tr('Today')
    if (day === addDays(todayKey, 1)) return tr('Tomorrow')
    return parseDateKey(day).toLocaleDateString(appLocale(), { weekday: 'long', day: 'numeric', month: 'short' })
  }
  const plannedBy = (v: WeekVideo) => (v.mine ? tr('Planned by you') : tr('Planned by {name}', { name: partnerName }))

  async function toggleWatched(v: WeekVideo) {
    const watched = !v.watchedByMe
    setBusy(v.id)
    const patch = (x: WeekVideo) => (x.id === v.id ? { ...x, watchedByMe: watched } : x)
    setData(d => (d ? { ...d, videos: d.videos.map(patch) } : d))
    setPlaying(p => (p ? patch(p) : p))
    try {
      await setVideoWatched(supabase, v.id, userId, watched)
    } catch {
      toast.error(tr('Couldn\'t save. Check your connection and try again.'))
      load()
    } finally {
      setBusy(null)
    }
  }

  async function remove(v: WeekVideo) {
    setBusy(v.id)
    try {
      await removeVideo(supabase, v.id)
      setPlaying(null)
      setData(d => (d ? { ...d, videos: d.videos.filter(x => x.id !== v.id) } : d))
      toast.success(tr('Removed from the week'))
    } catch {
      toast.error(tr('Couldn\'t remove it. Check your connection and try again.'))
    } finally {
      setBusy(null)
    }
  }

  if (failed) {
    return <p className="rounded-2xl border border-dashed p-4 text-center text-sm text-muted-foreground">{tr('Couldn\'t load the videos. Check your connection and try again.')}</p>
  }
  if (!data) {
    return <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-violet-600" /></div>
  }

  const thisWeek = data.videos.filter(v => v.day <= addDays(weekKey, 6))
  const featured = featuredVideo(data.videos, todayKey)
  // Upcoming first, then this week's earlier ones, dimmed
  const rest = data.videos.filter(v => v.id !== featured?.id)
  const others = [...rest.filter(v => v.day >= todayKey), ...rest.filter(v => v.day < todayKey).reverse()]

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="min-w-0">
          <h2 className="text-xl font-black">{tr('Watch this week')}</h2>
          <p className="text-[13px] text-muted-foreground">
            {weekLabel(weekKey)} · {tr('{n} {n:video|videos} planned', { n: thisWeek.length })}
          </p>
        </div>
        {data.ready && (
          <button
            onClick={() => setPlanning(true)}
            className="flex h-10 shrink-0 items-center gap-1 rounded-xl bg-violet-100 px-3 text-[13px] font-extrabold text-violet-800 transition hover:bg-violet-200 dark:bg-violet-500/15 dark:text-violet-200"
          >
            <Plus className="h-4 w-4" />{tr('Plan a video')}
          </button>
        )}
      </div>

      {!data.ready ? (
        <p className="rounded-2xl border border-dashed p-4 text-center text-sm text-muted-foreground">
          {tr('Videos for the week need a quick database update first: run the weekly videos migration in Supabase.')}
        </p>
      ) : !featured ? (
        <button
          onClick={() => setPlanning(true)}
          className="w-full rounded-3xl border border-dashed border-violet-300 bg-violet-50/60 p-5 text-left transition hover:bg-violet-50 dark:border-violet-800 dark:bg-violet-950/20"
        >
          <p className="text-[15px] font-bold">{tr('Plan a video to watch this week')}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {partner
              ? tr('Paste a YouTube link and pick a day. {name} sees it in the Feed too.', { name: partnerName })
              : tr('Paste a YouTube link and pick a day.')}
          </p>
        </button>
      ) : (
        <>
          {/* The video to watch now, big */}
          <article className="overflow-hidden rounded-3xl border border-border/60 bg-card shadow-sm">
            <Thumbnail video={featured} onPlay={() => setPlaying(featured)} big label={tr('Play {title}', { title: featured.title || tr('YouTube video') })} />
            <div className="space-y-3 p-4">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wide text-violet-700 dark:text-violet-300">{dayLabel(featured.day)}</p>
                <h3 className="mt-0.5 line-clamp-2 text-[17px] font-extrabold leading-snug">{featured.title || tr('YouTube video')}</h3>
                <p className="mt-0.5 text-[13px] text-muted-foreground">
                  {plannedBy(featured)}{featured.channel ? ` · ${featured.channel}` : ''}
                </p>
                {featured.note && <p className="mt-1.5 text-sm italic text-foreground/80">“{featured.note}”</p>}
              </div>
              <WatchedChips video={featured} partner={partner ? partnerName : null} />
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => setPlaying(featured)} className="flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-violet-600 text-[15px] font-extrabold text-white transition hover:bg-violet-700">
                  <Play className="h-4 w-4 fill-current" />{tr('Watch now')}
                </button>
                <WatchedButton video={featured} busy={busy === featured.id} onToggle={() => toggleWatched(featured)} />
              </div>
            </div>
          </article>

          {/* The rest of this week and next, in a row you swipe */}
          {others.length > 0 && (
            <div>
              <h3 className="mb-2 px-1 text-[15px] font-extrabold">{tr('Coming up')}</h3>
              <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0 [scrollbar-width:none]">
                {others.map(v => (
                  <div key={v.id} className={cn('w-40 shrink-0', v.day < todayKey && 'opacity-60')}>
                    <Thumbnail video={v} onPlay={() => setPlaying(v)} label={tr('Play {title}', { title: v.title || tr('YouTube video') })} />
                    <p className="mt-2 text-xs font-extrabold text-muted-foreground">{dayLabel(v.day)}</p>
                    <p className="line-clamp-2 text-sm font-bold leading-snug">{v.title || tr('YouTube video')}</p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">{plannedBy(v)}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <WatchDialog
        video={playing}
        onClose={() => setPlaying(null)}
        subtitle={playing ? `${dayLabel(playing.day)} · ${plannedBy(playing)}${playing.channel ? ` · ${playing.channel}` : ''}` : ''}
        partner={partner ? partnerName : null}
        busy={!!playing && busy === playing.id}
        onToggle={() => playing && toggleWatched(playing)}
        onRemove={() => playing && remove(playing)}
      />

      <PlanVideoDialog
        open={planning}
        onClose={() => setPlanning(false)}
        onPlanned={() => { setPlanning(false); load() }}
        todayKey={todayKey}
        weekKey={weekKey}
        partnerName={partner ? partnerName : null}
      />
    </section>
  )
}

// The video plays here; also opened from Home, which gives no onRemove
export function WatchDialog({ video, onClose, subtitle, partner, busy, onToggle, onRemove }: {
  video: WeekVideo | null
  onClose: () => void
  subtitle: string
  partner: string | null
  busy: boolean
  onToggle: () => void
  onRemove?: () => void
}) {
  const { tr } = useTranslation()
  return (
    <Dialog open={!!video} onOpenChange={o => { if (!o) onClose() }}>
      <DialogContent className="w-[95vw] max-w-3xl gap-0 overflow-hidden p-0">
        {video && (
          <>
            <div className="aspect-video w-full bg-black">
              <iframe
                key={video.id}
                src={embedUrl(video.youtube_id)}
                title={video.title || tr('YouTube video')}
                className="h-full w-full"
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
            <div className="space-y-3 p-4">
              <DialogHeader className="space-y-1 text-left">
                <DialogTitle className="text-base font-extrabold leading-snug">{video.title || tr('YouTube video')}</DialogTitle>
                <DialogDescription>{subtitle}</DialogDescription>
              </DialogHeader>
              {video.note && <p className="text-sm italic text-foreground/80">“{video.note}”</p>}
              <WatchedChips video={video} partner={partner} />
              <div className="flex flex-wrap gap-2">
                <WatchedButton video={video} busy={busy} onToggle={onToggle} />
                <a
                  href={watchUrl(video.youtube_id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-11 items-center gap-1.5 rounded-xl border border-border px-4 text-sm font-bold transition hover:bg-muted"
                >
                  <ExternalLink className="h-4 w-4" />{tr('Open in YouTube')}
                </a>
                {video.mine && onRemove && <RemoveButton busy={busy} onRemove={onRemove} />}
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function Thumbnail({ video, onPlay, big, label }: { video: WeekVideo; onPlay: () => void; big?: boolean; label: string }) {
  return (
    <button onClick={onPlay} aria-label={label} className={cn('group relative block aspect-video w-full overflow-hidden bg-zinc-900', big ? '' : 'rounded-2xl')}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={thumbnailUrl(video.youtube_id)} alt="" loading="lazy" className="h-full w-full object-cover transition group-hover:scale-[1.02]" />
      <span className={cn('absolute left-1/2 top-1/2 grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/95 shadow-lg', big ? 'h-14 w-14' : 'h-9 w-9')}>
        <Play className={cn('fill-violet-900 text-violet-900', big ? 'ml-0.5 h-6 w-6' : 'ml-0.5 h-4 w-4')} />
      </span>
      {video.watchedByMe && (
        <span className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-emerald-600 text-white">
          <Check className="h-3.5 w-3.5" />
        </span>
      )}
    </button>
  )
}

function WatchedChips({ video, partner }: { video: WeekVideo; partner: string | null }) {
  const { tr } = useTranslation()
  const chip = (who: string, watched: boolean) => (
    <span className={cn(
      'inline-flex items-center gap-1.5 rounded-full py-1 pl-1 pr-2.5 text-xs font-bold',
      watched ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200' : 'bg-muted text-foreground/75',
    )}>
      <span className={cn('grid h-5 w-5 place-items-center rounded-full text-[10px] font-extrabold text-white', watched ? 'bg-emerald-600' : 'bg-zinc-400 dark:bg-zinc-600')}>
        {who.trim().charAt(0).toUpperCase()}
      </span>
      {who} · {watched ? tr('Watched') : tr('Not yet')}
    </span>
  )
  return (
    <div className="flex flex-wrap gap-2">
      {chip(tr('You'), video.watchedByMe)}
      {partner && video.shared && chip(partner, video.watchedByPartner)}
    </div>
  )
}

function WatchedButton({ video, busy, onToggle }: { video: WeekVideo; busy: boolean; onToggle: () => void }) {
  const { tr } = useTranslation()
  return (
    <button
      onClick={onToggle}
      disabled={busy}
      aria-pressed={video.watchedByMe}
      className={cn(
        'flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-sm font-bold transition disabled:opacity-60',
        video.watchedByMe
          ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200'
          : 'border-border bg-background hover:bg-muted',
      )}
    >
      {video.watchedByMe && <Check className="h-4 w-4" />}
      {video.watchedByMe ? tr('Watched') : tr('Mark watched')}
    </button>
  )
}

function RemoveButton({ busy, onRemove }: { busy: boolean; onRemove: () => void }) {
  const { tr } = useTranslation()
  const [sure, setSure] = useState(false)
  return (
    <button
      onClick={() => (sure ? onRemove() : setSure(true))}
      disabled={busy}
      className={cn(
        'flex h-11 items-center gap-1.5 rounded-xl px-4 text-sm font-bold transition disabled:opacity-60',
        sure ? 'bg-rose-600 text-white' : 'text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10',
      )}
    >
      <Trash2 className="h-4 w-4" />{sure ? tr('Tap again to remove') : tr('Remove')}
    </button>
  )
}

function PlanVideoDialog({ open, onClose, onPlanned, todayKey, weekKey, partnerName }: {
  open: boolean
  onClose: () => void
  onPlanned: () => void
  todayKey: string
  weekKey: string
  partnerName: string | null
}) {
  const { tr } = useTranslation()
  const [link, setLink] = useState('')
  const [info, setInfo] = useState<{ id: string; title: string; channel: string | null } | null>(null)
  const [looking, setLooking] = useState(false)
  const [day, setDay] = useState(todayKey)
  const [shared, setShared] = useState(true)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  // A fresh form each time it opens
  useEffect(() => {
    if (open) { setLink(''); setInfo(null); setDay(todayKey); setShared(true); setNote('') }
  }, [open, todayKey])

  const id = youtubeId(link)
  const badLink = link.trim().length > 0 && !id

  // Fill in the title and channel from the link
  useEffect(() => {
    if (!id) { setInfo(null); return }
    let cancelled = false
    setLooking(true)
    const timer = setTimeout(async () => {
      let title = ''
      let channel: string | null = null
      try {
        const res = await fetch(`/api/video-info?id=${id}`)
        if (res.ok) ({ title, channel } = await res.json())
      } catch {}
      if (!cancelled) { setInfo({ id, title, channel }); setLooking(false) }
    }, 350)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [id])

  const weeks = [0, 7].map(offset => Array.from({ length: 7 }, (_, i) => addDays(weekKey, offset + i)))
  const chosen = parseDateKey(day).toLocaleDateString(appLocale(), { weekday: 'long' })

  async function save() {
    if (!info) return
    setSaving(true)
    try {
      await planVideo(createClient(), {
        day, youtubeId: info.id, title: info.title || tr('YouTube video'), channel: info.channel, note, shared: !!partnerName && shared,
      })
      toast.success(tr('Added to {day}', { day: chosen }))
      onPlanned()
    } catch {
      toast.error(tr('Couldn\'t save. Check your connection and try again.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={o => { if (!o && !saving) onClose() }}>
      <DialogContent className="w-[95vw] max-w-md max-h-[90svh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-black">{tr('Plan a video')}</DialogTitle>
          <DialogDescription>{tr('Paste a YouTube link and pick the day to watch it.')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="video-link" className="text-[13px] font-bold text-foreground/80">{tr('Video link (YouTube)')}</label>
            <input
              id="video-link"
              value={link}
              onChange={e => setLink(e.target.value)}
              inputMode="url"
              autoComplete="off"
              placeholder="https://youtu.be/…"
              className={cn(
                'h-11 w-full rounded-xl border bg-background px-3 text-[15px] outline-none focus:ring-2 focus:ring-violet-400/30',
                badLink ? 'border-rose-400' : 'border-border focus:border-violet-400',
              )}
            />
            {badLink && <p className="text-xs font-medium text-rose-600">{tr('That doesn\'t look like a YouTube link.')}</p>}
          </div>

          {id && (
            <div className="flex items-center gap-3 rounded-2xl bg-muted/50 p-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={thumbnailUrl(id)} alt="" className="aspect-video w-28 shrink-0 rounded-lg bg-zinc-900 object-cover" />
              <div className="min-w-0">
                {looking || !info ? (
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{tr('Finding the video…')}</p>
                ) : (
                  <>
                    <p className="line-clamp-2 text-sm font-bold leading-snug">{info.title || tr('YouTube video')}</p>
                    {info.channel && <p className="truncate text-xs text-muted-foreground">{info.channel}</p>}
                  </>
                )}
              </div>
            </div>
          )}

          <fieldset className="space-y-2">
            <legend className="mb-2 text-[13px] font-bold text-foreground/80">{tr('Which day?')}</legend>
            {weeks.map((days, w) => (
              <div key={w}>
                <p className="mb-1 text-xs font-semibold text-muted-foreground">{w === 0 ? tr('This week') : tr('Next week')}</p>
                <div className="grid grid-cols-7 gap-1.5">
                  {days.map(d => {
                    const date = parseDateKey(d)
                    const past = d < todayKey
                    return (
                      <button
                        key={d}
                        type="button"
                        disabled={past}
                        onClick={() => setDay(d)}
                        aria-pressed={day === d}
                        className={cn(
                          'flex h-12 flex-col items-center justify-center rounded-xl border text-center transition disabled:opacity-35',
                          day === d ? 'border-violet-600 bg-violet-600 text-white' : 'border-border bg-background hover:bg-muted',
                        )}
                      >
                        <span className="text-[10px] font-bold">{date.toLocaleDateString(appLocale(), { weekday: 'short' })}</span>
                        <span className="text-sm font-black">{date.getDate()}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </fieldset>

          {partnerName && (
            <label className="flex items-center justify-between gap-3">
              <span>
                <span className="block text-sm font-bold">{tr('Watch it with {name}', { name: partnerName })}</span>
                <span className="block text-xs text-muted-foreground">{tr('{name} sees it in the Feed too.', { name: partnerName })}</span>
              </span>
              <Switch checked={shared} onCheckedChange={setShared} />
            </label>
          )}

          <div className="space-y-1.5">
            <label htmlFor="video-note" className="text-[13px] font-bold text-foreground/80">{tr('A note (optional)')}</label>
            <textarea
              id="video-note"
              value={note}
              onChange={e => setNote(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder={tr('Why this one?')}
              className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2.5 text-[15px] outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30"
            />
          </div>

          <button
            onClick={save}
            disabled={!info || looking || saving}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 text-[15px] font-extrabold text-white transition hover:bg-violet-700 disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {tr('Add to {day}', { day: chosen })}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
