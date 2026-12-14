'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from '@/contexts/TranslationContext'
import { Heart, Loader2, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { appLocale } from '@/lib/i18n'
import { HelpTip } from '@/components/ui/help-tip'
import WeeklyVideos from '@/components/library/WeeklyVideos'
import { toLocalDateKey, parseDateKey } from '@/lib/dates'
import {
  bookKey, highlightOfWeek, joinBook, loadFeed, progress, setLike, shareBook,
  type FeedData, type FeedNote, type ShelfBook,
} from '@/lib/read/feed'

// Library › Feed: "Our shelf" (the books you read together, with both of your progress)
// and the notes you both take, filtered by person or by book, with the week's most
// liked note as the Highlight of the week.

type Filter = 'both' | 'me' | 'partner' | 'book'
const COVERS = ['#4c1d95', '#0f766e', '#9a3412', '#1e3a8a', '#831843', '#3f6212']
const coverFor = (key: string) => COVERS[[...key].reduce((a, c) => a + c.charCodeAt(0), 0) % COVERS.length]

export default function LibraryFeed() {
  const { tr } = useTranslation()
  const [userId, setUserId] = useState<string | null>(null)
  const [data, setData] = useState<FeedData | null>(null)
  const [failed, setFailed] = useState(false)
  const [filter, setFilter] = useState<Filter>('both')
  const [selected, setSelected] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    setUserId(user.id)
    try {
      setData(await loadFeed(supabase, user.id))
      setFailed(false)
    } catch (err) {
      console.error('Failed to load the feed', err)
      setFailed(true)
    }
  }, [])
  useEffect(() => { void load() }, [load])

  const partnerName = data?.partner?.name || tr('Partner')
  const notes = useMemo(() => {
    if (!data) return []
    return data.notes.filter(n =>
      filter === 'me' ? n.who === 'me'
        : filter === 'partner' ? n.who === 'partner'
          : filter === 'book' ? n.bookKey === selected
            : true)
  }, [data, filter, selected])
  const highlight = useMemo(() => (data ? highlightOfWeek(data.notes, toLocalDateKey(new Date())) : null), [data])

  function pickBook(b: ShelfBook) {
    if (selected === b.key && filter === 'book') { setSelected(null); setFilter('both'); return }
    setSelected(b.key)
    setFilter('book')
  }

  async function toggleLike(n: FeedNote) {
    if (!data?.likesReady) { toast(tr('Likes need a quick database update first: run the Library Feed migration in Supabase.')); return }
    const like = !n.likedByMe
    const patch = (list: FeedNote[]) => list.map(x => (x.id === n.id ? { ...x, likedByMe: like, likes: x.likes + (like ? 1 : -1) } : x))
    setData(d => (d ? { ...d, notes: patch(d.notes) } : d))
    try {
      await setLike(createClient(), n.id, like)
    } catch {
      setData(d => (d ? { ...d, notes: d.notes.map(x => (x.id === n.id ? n : x)) } : d))
      toast.error(tr('Couldn\'t save that. Check your connection.'))
    }
  }

  async function run(id: string, job: () => Promise<void>, done: string) {
    setBusy(id)
    try {
      await job()
      toast.success(done)
      await load()
    } catch {
      toast.error(tr('Couldn\'t save that. Check your connection.'))
    } finally {
      setBusy(null)
    }
  }

  const when = (date: string) => {
    const today = toLocalDateKey(new Date())
    if (date === today) return tr('today')
    const y = new Date(); y.setDate(y.getDate() - 1)
    if (date === toLocalDateKey(y)) return tr('yesterday')
    return parseDateKey(date).toLocaleDateString(appLocale(), { day: 'numeric', month: 'short' })
  }
  const whoName = (n: FeedNote) => (n.who === 'me' ? tr('You') : partnerName)

  if (failed) {
    return <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">{tr('Couldn\'t load the feed. Check your connection and try again.')}</p>
  }
  if (!data) {
    return <div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-violet-600" /></div>
  }

  // Books you could put on the shared shelf, and books your partner shared that you don't have
  const shelfKeys = new Set(data.shelf.map(b => b.key))
  const toShare = data.mine.filter(r => r.visibility !== 'shared' && !shelfKeys.has(bookKey(r.title)))
  const toJoin = data.shelf.filter(b => b.theirs && !b.mine)

  return (
    <div className="space-y-4">
      {/* Videos you plan for the week, with your partner, above the books */}
      {userId && <WeeklyVideos userId={userId} partner={data.partner} />}
      {userId && <div className="h-px bg-border/70" />}

      <div className="flex items-baseline justify-between px-1">
        <div className="flex items-center gap-1">
          <h2 className="text-xl font-black">{tr('Our shelf')}</h2>
          <HelpTip topic="library.feed" align="left" className="-my-1" />
        </div>
        <button onClick={() => setPicking(true)} className="py-2 text-sm font-bold text-violet-700 dark:text-violet-400">+ {tr('Add a book')}</button>
      </div>

      {/* The shared shelf: tap a book to see only its notes */}
      <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {data.shelf.map(b => {
          const on = filter === 'book' && selected === b.key
          return (
            <button key={b.key} onClick={() => pickBook(b)} aria-pressed={on} className="flex w-[108px] shrink-0 flex-col gap-1.5 text-left">
              <div
                className={`flex h-[150px] w-full flex-col justify-between rounded-2xl p-2.5 ${on ? 'outline outline-[3px] outline-offset-2 outline-violet-600' : ''}`}
                style={{ backgroundColor: coverFor(b.key) }}
              >
                <span className="line-clamp-4 text-[11px] font-extrabold leading-tight text-white">{b.title}</span>
                {b.author && <span className="truncate text-[9px] text-white/75">{b.author}</span>}
              </div>
              <div className="flex gap-1" aria-hidden="true">
                <div className="h-[5px] flex-1 rounded-full bg-muted"><div className="h-[5px] rounded-full bg-violet-600" style={{ width: `${Math.round(progress(b.mine) * 100)}%` }} /></div>
                <div className="h-[5px] flex-1 rounded-full bg-muted"><div className="h-[5px] rounded-full bg-amber-600" style={{ width: `${Math.round(progress(b.theirs) * 100)}%` }} /></div>
              </div>
              <span className="text-[11px] leading-tight text-muted-foreground">
                {b.mine ? tr('You {p}%', { p: Math.round(progress(b.mine) * 100) }) : tr('Not on your shelf')}
                {' · '}
                {b.theirs ? `${partnerName} ${Math.round(progress(b.theirs) * 100)}%` : tr('{name} not yet', { name: partnerName })}
              </span>
            </button>
          )
        })}
        <button onClick={() => setPicking(true)} className="flex h-[150px] w-[108px] shrink-0 items-center justify-center rounded-2xl border-2 border-dashed border-muted-foreground/30 p-2.5 text-center text-xs font-bold text-muted-foreground">
          {tr('Pick a book to read together')}
        </button>
      </div>

      {/* Whose notes */}
      <div className="flex flex-wrap gap-1.5">
        {([['both', tr('Both of us')], ['me', tr('Me')], ['partner', partnerName], ...(selected ? [['book', tr('This book')]] : [])] as [Filter, string][]).map(([f, label]) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            aria-pressed={filter === f}
            className={`h-8 rounded-full px-3 text-xs font-bold transition ${filter === f ? 'bg-violet-600 text-white' : 'bg-muted text-muted-foreground'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* The week's most liked note */}
      {highlight && filter === 'both' && (
        <article className="space-y-2.5 rounded-[22px] bg-[#1e1b4b] p-4 text-violet-100">
          <p className="text-[10px] font-black tracking-[0.2em] text-violet-300">{tr('HIGHLIGHT OF THE WEEK')}</p>
          <p className="font-serif text-lg italic leading-snug text-white">“{highlight.note}”</p>
          <p className="text-xs text-violet-300">
            {highlight.who === 'me' ? tr('Yours') : partnerName} · {highlight.bookTitle}{highlight.page ? `, p. ${highlight.page}` : ''} · {tr('{n} {n:like|likes}', { n: highlight.likes })}
          </p>
        </article>
      )}

      {/* The notes */}
      {data.shelf.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-6 text-center">
          <p className="text-sm font-semibold">{tr('Your shared shelf is empty')}</p>
          <p className="mt-1 text-xs text-muted-foreground">{tr('Share a book you are reading, or pick one {name} shared, and your notes will appear here.', { name: partnerName })}</p>
        </div>
      ) : notes.length === 0 ? (
        <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">{tr('No notes here yet. Notes come from your reading logs.')}</p>
      ) : (
        <ul className="space-y-2.5">
          {notes.map(n => (
            <li key={n.id} className="flex gap-3 rounded-[20px] bg-card p-3.5 shadow-sm">
              <span aria-hidden="true" className={`w-1 shrink-0 rounded-full ${n.who === 'me' ? 'bg-violet-600' : 'bg-amber-600'}`} />
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="font-serif text-[15px] leading-relaxed">“{n.note}”</p>
                <div className="flex items-center gap-2">
                  <p className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
                    {whoName(n)} · {filter !== 'book' && `${n.bookTitle} · `}{n.page ? `p. ${n.page} · ` : ''}{when(n.date)}
                  </p>
                  <button
                    onClick={() => toggleLike(n)}
                    aria-label={n.likedByMe ? tr('Unlike') : tr('Like')}
                    aria-pressed={n.likedByMe}
                    className={`flex h-8 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-bold ${n.likedByMe ? 'text-rose-600' : 'text-muted-foreground'}`}
                  >
                    <Heart className={`h-4 w-4 ${n.likedByMe ? 'fill-rose-600' : ''}`} />{n.likes > 0 && n.likes}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Choose a book for the shared shelf */}
      {picking && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center" onClick={() => setPicking(false)}>
          <div onClick={e => e.stopPropagation()} className="max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-background p-5 shadow-2xl sm:rounded-3xl" style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 1.25rem)' }}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-black">{tr('Read together')}</h3>
              <button onClick={() => setPicking(false)} aria-label={tr('Close')} className="grid h-9 w-9 place-items-center rounded-full hover:bg-muted"><X className="h-4 w-4" /></button>
            </div>
            {toJoin.length > 0 && (
              <div className="mb-4 space-y-2">
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{tr('Shared by {name}', { name: partnerName })}</p>
                {toJoin.map(b => (
                  <div key={b.key} className="flex items-center gap-3 rounded-2xl border p-3">
                    <span className="h-10 w-7 shrink-0 rounded-md" style={{ backgroundColor: coverFor(b.key) }} aria-hidden="true" />
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold">{b.title}</span><span className="block truncate text-xs text-muted-foreground">{b.author}</span></span>
                    <button disabled={busy !== null} onClick={() => userId && b.theirs && run(b.key, () => joinBook(createClient(), userId, b.theirs!), tr('Added to your shelf'))}
                      className="shrink-0 rounded-xl bg-violet-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
                      {busy === b.key ? <Loader2 className="h-4 w-4 animate-spin" /> : tr('Read it too')}
                    </button>
                  </div>
                ))}
              </div>
            )}
            <p className="mb-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">{tr('From your books')}</p>
            {toShare.length === 0 ? (
              <p className="rounded-2xl border border-dashed p-4 text-center text-xs text-muted-foreground">{tr('Every book of yours is already on the shared shelf. Add a new one in Read.')}</p>
            ) : (
              <div className="space-y-2">
                {toShare.map(r => (
                  <div key={r.id} className="flex items-center gap-3 rounded-2xl border p-3">
                    <span className="h-10 w-7 shrink-0 rounded-md" style={{ backgroundColor: coverFor(bookKey(r.title)) }} aria-hidden="true" />
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold">{r.title}</span><span className="block truncate text-xs text-muted-foreground">{r.author}</span></span>
                    <button disabled={busy !== null} onClick={() => run(r.id, () => shareBook(createClient(), r.id), tr('Shared with {name}', { name: partnerName }))}
                      className="flex shrink-0 items-center gap-1 rounded-xl border border-violet-300 px-3 py-2 text-xs font-bold text-violet-700 disabled:opacity-50 dark:border-violet-700 dark:text-violet-300">
                      {busy === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Plus className="h-3.5 w-3.5" />{tr('Share')}</>}
                    </button>
                  </div>
                ))}
              </div>
            )}
            <p className="mt-3 text-[11px] text-muted-foreground">{tr('Sharing a book shows it and its reading notes to {name}.', { name: partnerName })}</p>
          </div>
        </div>
      )}
    </div>
  )
}
