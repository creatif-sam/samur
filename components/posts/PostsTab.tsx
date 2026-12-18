'use client'

import { useTranslation } from '@/contexts/TranslationContext'
import { HelpTip } from '@/components/ui/help-tip'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { BookMarked, ImagePlus, Loader2, Lock, NotebookPen, Plus, RefreshCw, Search, Send, Users, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { PostComment, PostReaction } from '@/lib/types'
import { clearDraft, loadDraft, saveDraft } from '@/lib/offline'
import { POST_KINDS, composePost, dayLabel, kindInfo, parsePost, type PostKind } from '@/lib/posts'
import DictationButton, { appendDictation } from '@/components/DictationButton'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import PostCard, { type PostWithProfile } from '@/components/posts/PostCard'
import DailyJournalModal from '@/components/posts/DailyJournalModal'
import { cn } from '@/lib/utils'
import { MAX_POST_PHOTOS, deletePostImages, uploadPostImage } from '@/lib/postImages'
import { NEW_NOTIFICATION } from '@/lib/notifications/live'

const PAGE_SIZE = 15
const COMPOSER_DRAFT_KEY = 'post-composer'
const lastSeenKey = (uid: string) => `posts-last-seen-${uid}`

type FeedData = {
  reactions: Record<string, PostReaction[]>
  comments: Record<string, PostComment[]>
}
type Filter = 'all' | 'partner' | 'mine' | 'private' | 'answered' | PostKind
type Draft = { content: string; visibility: 'private' | 'shared'; kind?: PostKind | null; images?: string[] }
// A photo in the composer: shown from the device at once, then from storage once uploaded
type ComposerPhoto = { id: string; preview: string; url: string | null }

function group<T extends { post_id: string }>(rows: T[]) {
  const map: Record<string, T[]> = {}
  for (const r of rows) (map[r.post_id] ??= []).push(r)
  return map
}

export default function PostsTab() {
  const { tr } = useTranslation()
  const [posts, setPosts] = useState<PostWithProfile[]>([])
  const [feed, setFeed] = useState<FeedData>({ reactions: {}, comments: {} })
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [showComposer, setShowComposer] = useState(false)
  const [showJournalModal, setShowJournalModal] = useState(false)
  const [content, setContent] = useState('')
  const [kind, setKind] = useState<PostKind | null>(null)
  const [visibility, setVisibility] = useState<'private' | 'shared'>('shared')
  const [userId, setUserId] = useState<string | null>(null)
  const [partnerId, setPartnerId] = useState<string | null>(null)
  const [partnerName, setPartnerName] = useState('')
  const [me, setMe] = useState<{ name: string; avatar: string | null }>({ name: 'You', avatar: null })
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  // The search the list was read with: every post is searched, not only those on screen
  const [term, setTerm] = useState('')
  // Goes up each time the first page is read again, so the cards take new likes and comments
  const [version, setVersion] = useState(0)
  const latestRead = useRef(0)
  const [showSearch, setShowSearch] = useState(false)
  // Partner posts newer than this were posted since your last visit
  const [seenBefore, setSeenBefore] = useState<string | null>(null)
  const composerRef = useRef<HTMLTextAreaElement | null>(null)
  const [photos, setPhotos] = useState<ComposerPhoto[]>([])
  // The photo shown large in the composer (the newest by default)
  const [activePhotoId, setActivePhotoId] = useState<string | null>(null)
  const photoInputRef = useRef<HTMLInputElement | null>(null)
  const uploadedUrls = photos.flatMap(p => (p.url ? [p.url] : []))
  const uploading = photos.some(p => !p.url)
  // Photos removed (or the composer closed) while still uploading; deleted from storage once their upload lands
  const removedWhileUploading = useRef(new Set<string>())

  useEffect(() => {
    // Bring back an unfinished post
    const draft = loadDraft<Draft>(COMPOSER_DRAFT_KEY)
    if (draft?.content || draft?.images?.length) {
      setContent(draft.content ?? '')
      setPhotos((draft.images ?? []).map(url => ({ id: url, preview: url, url })))
      setVisibility(draft.visibility)
      setKind(draft.kind ?? null)
      setShowComposer(true)
    }
    init()
  }, [])

  // Keep the composer text on the device until it's posted
  useEffect(() => {
    const timer = setTimeout(() => {
      if (content.trim() || uploadedUrls.length) saveDraft(COMPOSER_DRAFT_KEY, { content, visibility, kind, images: uploadedUrls })
      else clearDraft(COMPOSER_DRAFT_KEY)
    }, 400)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content, visibility, kind, uploadedUrls.join(' ')])

  async function init() {
    const supabase = createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) { setLoading(false); return }
    setUserId(user.id)

    try {
      setSeenBefore(localStorage.getItem(lastSeenKey(user.id)))
      localStorage.setItem(lastSeenKey(user.id), new Date().toISOString())
    } catch {}

    const { data: profile } = await supabase.from('profiles').select('name, avatar_url, partner_id').eq('id', user.id).maybeSingle()
    setMe({ name: profile?.name || user.user_metadata?.name || 'You', avatar: profile?.avatar_url ?? null })
    const pid: string | null = profile?.partner_id ?? null
    setPartnerId(pid)
    if (pid) {
      const { data: partner } = await supabase.from('profiles').select('name').eq('id', pid).maybeSingle()
      setPartnerName(partner?.name?.split(' ')[0] || 'Partner')
    }
    await loadPage(user.id, pid, 0)
  }

  // Your own posts (shared or private) plus your partner's shared posts, newest first
  async function loadPage(uid: string, pid: string | null, offset: number, search = '', size = PAGE_SIZE) {
    const supabase = createClient()
    const ticket = ++latestRead.current
    if (offset > 0) setLoadingMore(true)
    try {
      let q = supabase
        .from('posts')
        .select(`*, profiles:author_id (name, avatar_url)`)
        .order('created_at', { ascending: false })
        .range(offset, offset + size) // one extra row tells us if there's more
      q = pid
        ? q.or(`author_id.eq.${uid},and(author_id.eq.${pid},visibility.eq.shared)`)
        : q.eq('author_id', uid)
      if (search) q = q.ilike('content', `%${search.replace(/[\\%_]/g, c => `\\${c}`)}%`)

      const { data, error } = await q
      if (error) throw error
      // A newer read (another search, a refresh) has started: this one is out of date
      if (ticket !== latestRead.current) return
      const rows = (data ?? []) as PostWithProfile[]
      const page = rows.slice(0, size)
      setHasMore(rows.length > size)

      // Likes and comments for the whole page in two queries
      const ids = page.map(p => p.id)
      const [{ data: reactions }, { data: comments }] = ids.length
        ? await Promise.all([
            supabase.from('post_reactions').select('*').in('post_id', ids),
            supabase
              .from('post_comments')
              .select('*, profiles:author_id (name, avatar_url)')
              .in('post_id', ids)
              .order('created_at', { ascending: true }),
          ])
        : [{ data: [] }, { data: [] }]

      const nextReactions = group((reactions ?? []) as PostReaction[])
      const nextComments = group((comments ?? []) as PostComment[])
      setFeed(prev => offset === 0
        ? { reactions: nextReactions, comments: nextComments }
        : { reactions: { ...prev.reactions, ...nextReactions }, comments: { ...prev.comments, ...nextComments } })
      setPosts(prev => (offset === 0 ? page : [...prev, ...page]))
      if (offset === 0) setVersion(v => v + 1)
    } catch (err) {
      console.error('Failed to load posts', err)
      toast.error(tr('Couldn\'t load posts. Check your connection.'))
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }

  async function refresh() {
    if (!userId || refreshing) return
    setRefreshing(true)
    await loadPage(userId, partnerId, 0, term, Math.max(PAGE_SIZE, posts.length))
    setRefreshing(false)
  }

  function openComposer(nextKind: PostKind | null = kind) {
    setKind(nextKind)
    setShowComposer(true)
    // Focus after the composer renders
    setTimeout(() => composerRef.current?.focus(), 50)
  }

  // After posting: the photos now belong to the post
  function resetComposer() {
    photos.forEach(p => { if (p.preview.startsWith('blob:')) URL.revokeObjectURL(p.preview) })
    setPhotos([])
    setShowComposer(false)
    setContent('')
    setKind(null)
    clearDraft(COMPOSER_DRAFT_KEY)
  }

  // Closing without posting throws the draft away, photos included
  function closeComposer() {
    void deletePostImages(createClient(), uploadedUrls)
    photos.forEach(p => { if (!p.url) removedWhileUploading.current.add(p.id) })
    resetComposer()
  }

  async function addPhotos(files: FileList | null) {
    if (!files?.length || !userId) return
    const room = MAX_POST_PHOTOS - photos.length
    const picked = Array.from(files).slice(0, Math.max(0, room))
    if (files.length > room) toast.message(tr('Up to {MAX_POST_PHOTOS} photos per post', { MAX_POST_PHOTOS: MAX_POST_PHOTOS }))
    const added = picked.map(file => ({ file, photo: { id: crypto.randomUUID(), preview: URL.createObjectURL(file), url: null } as ComposerPhoto }))
    setPhotos(prev => [...prev, ...added.map(a => a.photo)])
    if (added.length) setActivePhotoId(added[0].photo.id)
    const supabase = createClient()
    await Promise.all(added.map(async ({ file, photo }) => {
      try {
        const url = await uploadPostImage(supabase, userId, file)
        if (removedWhileUploading.current.delete(photo.id)) {
          void deletePostImages(supabase, [url])
          return
        }
        setPhotos(prev => prev.map(p => (p.id === photo.id ? { ...p, url } : p)))
      } catch (err) {
        URL.revokeObjectURL(photo.preview)
        setPhotos(prev => prev.filter(p => p.id !== photo.id))
        if (removedWhileUploading.current.delete(photo.id)) return
        const msg = err instanceof Error ? err.message : ''
        toast.error(/bucket|not found|policy|row-level/i.test(msg) ? tr('Photos need a quick database update first (the post photos migration).') : msg || tr('Couldn\'t add that photo'))
      }
    }))
  }

  function removePhoto(id: string) {
    const photo = photos.find(p => p.id === id)
    if (!photo) return
    if (photo.preview.startsWith('blob:')) URL.revokeObjectURL(photo.preview)
    if (photo.url) void deletePostImages(createClient(), [photo.url])
    else removedWhileUploading.current.add(id)
    setPhotos(prev => prev.filter(p => p.id !== id))
  }

  async function createPost() {
    if ((!content.trim() && !uploadedUrls.length) || uploading || isSubmitting || !userId) return
    setIsSubmitting(true)
    try {
      const res = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: content.trim() ? composePost(kind, content) : '', visibility, image_urls: uploadedUrls }),
      })
      const result = await res.json().catch(() => ({}))
      if (!res.ok) { toast.error(result.error || tr('Failed to publish post')); return }
      toast.success(visibility === 'shared' ? tr('Shared with {value}', { value: partnerName || tr('your partner') }) : tr('Saved privately'))
      resetComposer()
      await loadPage(userId, partnerId, 0, term)
    } catch (err) {
      console.error('Network error while posting:', err)
      toast.error(tr('Couldn\'t post. Your text is kept as a draft; try again when you\'re online.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function updatePost(id: string, updated: string) {
    const { error } = await createClient().from('posts').update({ content: updated }).eq('id', id)
    if (error) {
      toast.error(error.message || tr('Couldn\'t save the post'))
      return false
    }
    setPosts(prev => prev.map(p => p.id === id ? { ...p, content: updated } : p))
    toast.success(tr('Post updated'))
    return true
  }

  // Mark a prayer request as answered (or undo it) and let your partner rejoice with you
  async function toggleAnswered(id: string, answered: boolean) {
    const answeredAt = answered ? new Date().toISOString() : null
    const { error } = await createClient().from('posts').update({ answered_at: answeredAt }).eq('id', id)
    if (error) {
      toast.error(/answered_at/.test(error.message) ? tr('Answered prayers need the latest database update first') : error.message || tr('Couldn\'t update the prayer request'))
      return false
    }
    const post = posts.find(p => p.id === id)
    setPosts(prev => prev.map(p => (p.id === id ? { ...p, answered_at: answeredAt } : p)))
    toast.success(answered ? tr('Praise God! Marked as answered 🙌') : tr('Marked as not answered yet'))
    if (answered && post?.visibility === 'shared' && partnerId) {
      const words = parsePost(post.content).body
      fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUserId: partnerId,
          type: 'post',
          title: 'Prayer answered 🙌',
          body: `${me.name}'s prayer was answered: ${words.slice(0, 60)}${words.length > 60 ? '…' : ''}`,
          url: '/protected/posts?tab=posts',
        }),
      }).catch(() => {})
    }
    return true
  }

  // Share a private post with your partner (they hear about it), or keep a shared one to yourself
  async function setPostVisibility(id: string, next: 'private' | 'shared') {
    const { error } = await createClient()
      .from('posts')
      .update({ visibility: next, partner_id: next === 'shared' ? partnerId : null })
      .eq('id', id)
    if (error) {
      toast.error(tr('Couldn\'t change who can see it'))
      return false
    }
    const post = posts.find(p => p.id === id)
    setPosts(prev => prev.map(p => (p.id === id ? { ...p, visibility: next } : p)))
    toast.success(next === 'shared' ? tr('Shared with {value}', { value: partnerName || tr('your partner') }) : tr('Now just for you'))
    if (next === 'shared' && partnerId && post) {
      const words = parsePost(post.content).body
      fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUserId: partnerId,
          type: 'post',
          title: 'New post from your partner 🤍',
          body: words ? words.slice(0, 60) + (words.length > 60 ? '...' : '') : '📷',
          url: '/protected/posts?tab=posts',
        }),
      }).catch(() => {})
    }
    return true
  }

  // Search every post, not only the ones on screen (a moment after typing stops)
  useEffect(() => {
    if (!userId) return
    const next = query.trim()
    if (next === term) return
    const timer = setTimeout(() => { setTerm(next); void loadPage(userId, partnerId, 0, next) }, 350)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, userId])

  // Read the feed again when your partner posts, comments or likes, and on coming back to the app
  const readAgain = useRef(() => {})
  readAgain.current = () => { if (userId) void loadPage(userId, partnerId, 0, term, Math.max(PAGE_SIZE, posts.length)) }
  useEffect(() => {
    let last = Date.now()
    const again = () => { last = Date.now(); readAgain.current() }
    const onNews = (e: Event) => {
      if (['post', 'comment', 'mention', 'like'].includes((e as CustomEvent<{ type?: string }>).detail?.type ?? '')) again()
    }
    const onBack = () => { if (document.visibilityState === 'visible' && Date.now() - last > 30_000) again() }
    window.addEventListener(NEW_NOTIFICATION, onNews)
    document.addEventListener('visibilitychange', onBack)
    return () => {
      window.removeEventListener(NEW_NOTIFICATION, onNews)
      document.removeEventListener('visibilitychange', onBack)
    }
  }, [])

  async function deletePost(id: string) {
    const supabase = createClient()
    const photosOf = posts.find(p => p.id === id)?.image_urls
    const { error } = await supabase.from('posts').delete().eq('id', id)
    if (error) {
      toast.error(error.message || tr('Couldn\'t delete the post'))
      return false
    }
    void deletePostImages(supabase, photosOf)
    setPosts(prev => prev.filter(p => p.id !== id))
    toast.success(tr('Post deleted'))
    return true
  }

  const isNew = (p: PostWithProfile) => !!seenBefore && p.author_id !== userId && p.created_at > seenBefore
  const newCount = posts.filter(isNew).length

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: posts.length, partner: 0, mine: 0, private: 0, answered: 0 }
    for (const p of posts) {
      if (p.author_id === userId) c.mine++
      else c.partner++
      if (p.visibility === 'private') c.private++
      if (p.answered_at) c.answered++
      const k = parsePost(p.content).kind
      if (k) c[k] = (c[k] ?? 0) + 1
    }
    return c
  }, [posts, userId])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return posts.filter(p => {
      if (filter === 'partner' && p.author_id === userId) return false
      if (filter === 'mine' && p.author_id !== userId) return false
      if (filter === 'private' && p.visibility !== 'private') return false
      if (filter === 'answered' && !p.answered_at) return false
      if (POST_KINDS.some(k => k.id === filter) && parsePost(p.content).kind !== filter) return false
      return !q || p.content.toLowerCase().includes(q)
    })
  }, [posts, filter, query, userId])

  // Group the visible posts under day headings
  const sections = useMemo(() => {
    const out: { label: string; items: PostWithProfile[] }[] = []
    for (const p of visible) {
      const label = dayLabel(p.created_at)
      const last = out[out.length - 1]
      if (last && last.label === label) last.items.push(p)
      else out.push({ label, items: [p] })
    }
    return out
  }, [visible])

  if (loading || !userId) {
    return <div className="flex items-center justify-center min-h-[300px]"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
  }

  const initials = me.name.slice(0, 2).toUpperCase()
  const chips: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    ...(partnerId ? [{ id: 'partner' as const, label: partnerName || 'Partner' }] : []),
    { id: 'mine', label: 'Mine' },
    { id: 'private', label: 'Only me' },
    ...POST_KINDS.map(k => ({ id: k.id as Filter, label: `${k.emoji} ${k.label}` })),
    { id: 'answered', label: '🙌 Answered' },
  ]
  const activeKind = kindInfo(kind)

  return (
    <div className="space-y-4 pb-10">
      {showJournalModal && <DailyJournalModal onClose={() => setShowJournalModal(false)} />}

      {/* ── Composer ── */}
      {!showComposer ? (
        <div className="rounded-3xl border border-border/60 bg-card p-3 shadow-sm">
          <button onClick={() => openComposer(null)} className="flex w-full items-center gap-3 rounded-2xl px-1 py-1 text-left">
            <Avatar className="h-10 w-10">
              <AvatarImage src={me.avatar ?? undefined} />
              <AvatarFallback className="bg-violet-600 text-white text-sm font-bold">{initials}</AvatarFallback>
            </Avatar>
            <span className="flex-1 rounded-full bg-muted/60 px-4 py-2.5 text-sm text-muted-foreground">{tr('What\'s on your heart?')}</span>
          </button>
          <div className="mt-3 flex gap-1.5 overflow-x-auto no-scrollbar">
            {POST_KINDS.map(k => (
              <button
                key={k.id}
                onClick={() => openComposer(k.id)}
                className="shrink-0 rounded-full border border-border/70 px-3 py-1.5 text-xs font-semibold text-foreground/80 transition hover:bg-muted active:scale-95"
              >
                {k.emoji} {tr(k.label)}
              </button>
            ))}
            <button
              onClick={() => setShowJournalModal(true)}
              className="shrink-0 flex items-center gap-1.5 rounded-full bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700 transition hover:bg-violet-100 active:scale-95 dark:bg-violet-500/15 dark:text-violet-300"
            >
              <BookMarked className="h-3.5 w-3.5" />{' '}{tr('Journal my day')}
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-3xl border border-border bg-card shadow-lg overflow-hidden">
          <div className="flex items-center gap-3 px-4 pt-4 pb-2">
            <Avatar className="h-10 w-10">
              <AvatarImage src={me.avatar ?? undefined} />
              <AvatarFallback className="bg-violet-600 text-white text-sm font-bold">{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-none">{tr(me.name)}</p>
              <div className="mt-1.5 flex items-center gap-1">
                <button
                  onClick={() => setVisibility('shared')}
                  disabled={!partnerId}
                  className={cn(
                    'flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full transition-colors disabled:opacity-40',
                    visibility === 'shared'
                      ? 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300'
                      : 'text-muted-foreground hover:bg-muted'
                  )}
                >
                  <Users className="w-3 h-3" /> {partnerName ? tr('With {partnerName}', { partnerName: partnerName }) : tr('Shared')}
                </button>
                <button
                  onClick={() => setVisibility('private')}
                  className={cn(
                    'flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full transition-colors',
                    visibility === 'private'
                      ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      : 'text-muted-foreground hover:bg-muted'
                  )}
                >
                  <Lock className="w-3 h-3" />{' '}{tr('Only me')}
                </button>
              </div>
            </div>
            <button onClick={closeComposer} aria-label={tr('Close')} className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-muted" disabled={isSubmitting}>
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Post type */}
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar px-4 pt-1">
            {POST_KINDS.map(k => (
              <button
                key={k.id}
                onClick={() => setKind(kind === k.id ? null : k.id)}
                className={cn(
                  'shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold transition',
                  kind === k.id ? k.pill : 'bg-muted/60 text-muted-foreground hover:text-foreground',
                )}
              >
                {k.emoji} {tr(k.label)}
              </button>
            ))}
          </div>

          <Textarea
            ref={composerRef}
            autoFocus
            placeholder={activeKind?.prompt ?? tr('Share a thought, prayer, or reflection…')}
            className="min-h-[120px] border-none focus-visible:ring-0 resize-none px-4 py-3 text-[15px] leading-relaxed placeholder:text-muted-foreground/50 bg-transparent"
            value={content}
            onChange={e => setContent(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); createPost() } }}
            disabled={isSubmitting}
          />

          {photos.length > 0 && (() => {
            // A large preview of the chosen photo, with the others in a strip below
            const shown = photos.find(p => p.id === activePhotoId) ?? photos[photos.length - 1]
            const index = photos.indexOf(shown)
            return (
              <div className="px-4 pb-3">
                <div className="relative mx-auto aspect-[4/5] max-h-[22rem] w-full overflow-hidden rounded-2xl bg-muted">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={shown.preview} alt="" className={cn('h-full w-full object-cover transition-opacity', !shown.url && 'opacity-60')} />
                  {!shown.url && <Loader2 className="absolute inset-0 m-auto h-7 w-7 animate-spin text-white drop-shadow" />}
                  {photos.length > 1 && (
                    <span className="absolute left-3 top-3 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white">{index + 1}/{photos.length}</span>
                  )}
                  <button
                    onClick={() => removePhoto(shown.id)}
                    aria-label={tr('Remove photo')}
                    disabled={isSubmitting}
                    className="absolute right-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white backdrop-blur-sm"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto">
                  {photos.map(p => (
                    <button
                      key={p.id}
                      onClick={() => setActivePhotoId(p.id)}
                      aria-label={tr('Show photo')}
                      className={cn('relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-muted ring-offset-2 ring-offset-background transition', p.id === shown.id ? 'ring-2 ring-violet-600' : 'opacity-70')}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.preview} alt="" className="h-full w-full object-cover" />
                      {!p.url && <Loader2 className="absolute inset-0 m-auto h-4 w-4 animate-spin text-white drop-shadow" />}
                    </button>
                  ))}
                  {photos.length < MAX_POST_PHOTOS && (
                    <button
                      onClick={() => photoInputRef.current?.click()}
                      disabled={isSubmitting}
                      aria-label={tr('Add photos')}
                      className="grid h-14 w-14 shrink-0 place-items-center rounded-lg border-2 border-dashed border-border text-muted-foreground hover:text-foreground"
                    >
                      <Plus className="h-5 w-5" />
                    </button>
                  )}
                </div>
              </div>
            )
          })()}

          <div className="flex items-center gap-2 px-4 py-3 border-t border-border bg-muted/30">
            <p className="text-[11px] text-muted-foreground">
              {uploading ? tr('Adding photos…') : content.trim() || uploadedUrls.length ? tr('Draft saved on this device') : visibility === 'shared' && partnerName ? tr('{partnerName} will be notified', { partnerName: partnerName }) : ''}
            </p>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={e => { void addPhotos(e.target.files); e.target.value = '' }}
            />
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              disabled={isSubmitting || photos.length >= MAX_POST_PHOTOS}
              aria-label={tr('Add photos')}
              className="ml-auto grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
            >
              <ImagePlus className="h-[18px] w-[18px]" />
            </button>
            <DictationButton className="w-9 h-9" onText={text => setContent(c => appendDictation(c, text))} />
            <Button
              size="sm"
              onClick={createPost}
              disabled={isSubmitting || uploading || (!content.trim() && !uploadedUrls.length)}
              className="rounded-full px-5 text-xs font-semibold bg-violet-600 hover:bg-violet-700 text-white border-0"
            >
              {isSubmitting
                ? <><Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />{tr('Sharing…')}</>
                : visibility === 'shared'
                  ? <><Send className="w-3.5 h-3.5 mr-1.5" />{tr('Share')}</>
                  : <><Lock className="w-3.5 h-3.5 mr-1.5" />{tr('Save')}</>}
            </Button>
          </div>
        </div>
      )}

      {/* ── New from partner ── */}
      {newCount > 0 && filter === 'all' && !query && (
        <div className="flex items-center gap-3 rounded-2xl bg-violet-600 px-4 py-3 text-white shadow-lg shadow-violet-500/20">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white/70" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-white" />
          </span>
          <p className="flex-1 text-sm font-semibold">
            {tr('{newCount} new {newCount:post|posts} from {value2} since your last visit', { newCount: newCount, value2: partnerName || tr('your partner') })}
          </p>
        </div>
      )}

      {/* ── Filters + search ── */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <div className="flex flex-1 gap-1.5 overflow-x-auto no-scrollbar">
            {chips.map(c => {
              const n = counts[c.id] ?? 0
              if (c.id !== 'all' && c.id !== filter && n === 0) return null
              return (
                <button
                  key={c.id}
                  onClick={() => setFilter(c.id)}
                  className={cn(
                    'shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition',
                    filter === c.id ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground',
                  )}
                >
                  {tr(c.label)} <span className="ml-0.5 tabular-nums opacity-60">{n}</span>
                </button>
              )
            })}
          </div>
          <HelpTip topic="posts.feed" className="-mx-1" />
          <button
            onClick={() => { setShowSearch(s => !s); if (showSearch) setQuery('') }}
            aria-label={tr('Search posts')}
            className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-full transition', showSearch ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground')}
          >
            <Search className="h-4 w-4" />
          </button>
          <button onClick={refresh} aria-label={tr('Refresh')} className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
            <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
          </button>
        </div>
        {showSearch && (
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              autoFocus
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={tr('Search posts')}
              className="h-10 w-full rounded-2xl bg-muted/60 pl-9 pr-9 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
            />
            {query && (
              <button onClick={() => setQuery('')} aria-label={tr('Clear search')} className="absolute right-2 top-1/2 -translate-y-1/2 grid h-7 w-7 place-items-center rounded-full text-muted-foreground hover:bg-muted">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* ── Feed ── */}
      <section className="space-y-5">
        {sections.map(section => (
          <div key={section.label} className="space-y-3">
            <div className="flex items-center gap-3">
              <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">{tr(section.label)}</p>
              <div className="h-px flex-1 bg-border/60" />
            </div>
            {section.items.map(post => (
              <PostCard
                key={post.id}
                post={post}
                currentUserId={userId}
                isNew={isNew(post)}
                partnerName={partnerName}
                onToggleAnswered={toggleAnswered}
                onSetVisibility={partnerId ? setPostVisibility : undefined}
                version={version}
                highlight={query.trim()}
                initialReactions={feed.reactions[post.id] ?? []}
                initialComments={feed.comments[post.id] ?? []}
                onUpdate={updatePost}
                onDelete={deletePost}
              />
            ))}
          </div>
        ))}

        {hasMore && (
          <button
            onClick={() => loadPage(userId, partnerId, posts.length, term)}
            disabled={loadingMore}
            className="w-full py-3 rounded-2xl border border-border text-sm font-semibold text-muted-foreground disabled:opacity-60"
          >
            {loadingMore ? tr('Loading…') : (filter !== 'all' || query) ? tr('Load older posts to find more') : tr('Load older posts')}
          </button>
        )}

        {visible.length === 0 && (
          <div className="text-center py-14">
            <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center mx-auto mb-3">
              <NotebookPen className="w-6 h-6 text-muted-foreground" />
            </div>
            {posts.length === 0 ? (
              <>
                <p className="text-sm font-medium">{tr('No posts yet')}</p>
                <p className="text-xs text-muted-foreground mt-1">{tr('Share a prayer request or something you\'re grateful for.')}</p>
              </>
            ) : (
              <>
                <p className="text-sm font-medium">{tr('Nothing matches')}</p>
                <button onClick={() => { setFilter('all'); setQuery('') }} className="mt-2 text-xs font-bold text-violet-600 dark:text-violet-400">{tr('Show all posts')}</button>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
