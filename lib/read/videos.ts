import type { SupabaseClient } from '@supabase/supabase-js'
import { addDays } from '@/lib/dates'

// Library › Feed › Watch this week: YouTube videos you plan for a day of the week, alone or
// with your partner, and whether each of you has watched them.

export interface PlannedVideo {
  id: string
  owner_id: string
  day: string            // YYYY-MM-DD
  youtube_id: string
  title: string
  channel: string | null
  note: string | null
  shared: boolean
  created_at: string
}

export interface WeekVideo extends PlannedVideo {
  mine: boolean          // you planned it
  watchedByMe: boolean
  watchedByPartner: boolean
}

export interface WeekVideos {
  ready: boolean         // false until the weekly videos migration is run
  videos: WeekVideo[]
}

const missing = (msg?: string) => !!msg && /schema cache|does not exist|could not find the table/i.test(msg)

const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'www.youtube-nocookie.com', 'youtube-nocookie.com'])
const ID = /^[A-Za-z0-9_-]{11}$/

// The 11-character video id from a YouTube link (watch, youtu.be, shorts, live, embed), or null
export function youtubeId(link: string): string | null {
  const text = link.trim()
  if (ID.test(text)) return text
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
  } catch {
    return null
  }
  if (!YOUTUBE_HOSTS.has(url.hostname.toLowerCase())) return null
  const fromPath = (prefix: string) => {
    const parts = url.pathname.split('/').filter(Boolean)
    return parts[0] === prefix ? parts[1] : undefined
  }
  const candidate = url.hostname.toLowerCase() === 'youtu.be'
    ? url.pathname.split('/').filter(Boolean)[0]
    : url.searchParams.get('v') ?? fromPath('shorts') ?? fromPath('live') ?? fromPath('embed')
  return candidate && ID.test(candidate) ? candidate : null
}

export const thumbnailUrl = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
export const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`
export const embedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`

// This week and next, so a video planned for next Tuesday already shows under Coming up
export const loadWeekVideos = (supabase: SupabaseClient, userId: string, partnerId: string | null, weekStartKey: string) =>
  loadVideos(supabase, userId, partnerId, weekStartKey, addDays(weekStartKey, 13))

// Only one day's, for Home
export const loadDayVideos = async (supabase: SupabaseClient, userId: string, partnerId: string | null, day: string) =>
  (await loadVideos(supabase, userId, partnerId, day, day)).videos

async function loadVideos(supabase: SupabaseClient, userId: string, partnerId: string | null, from: string, to: string): Promise<WeekVideos> {
  const { data, error } = await supabase
    .from('planned_videos')
    .select('id, owner_id, day, youtube_id, title, channel, note, shared, created_at')
    .gte('day', from)
    .lte('day', to)
    .order('day', { ascending: true })
    .order('created_at', { ascending: true })
  if (error) {
    if (missing(error.message)) return { ready: false, videos: [] }
    throw error
  }
  const rows = (data ?? []) as PlannedVideo[]
  const watches = new Map<string, Set<string>>()
  if (rows.length) {
    const { data: w, error: wError } = await supabase.from('video_watches').select('video_id, user_id').in('video_id', rows.map(r => r.id))
    if (wError && !missing(wError.message)) throw wError
    for (const row of (w ?? []) as { video_id: string; user_id: string }[]) {
      if (!watches.has(row.video_id)) watches.set(row.video_id, new Set())
      watches.get(row.video_id)!.add(row.user_id)
    }
  }
  return {
    ready: true,
    videos: rows.map(r => ({
      ...r,
      mine: r.owner_id === userId,
      watchedByMe: watches.get(r.id)?.has(userId) ?? false,
      watchedByPartner: !!partnerId && (watches.get(r.id)?.has(partnerId) ?? false),
    })),
  }
}

export async function planVideo(
  supabase: SupabaseClient,
  video: { day: string; youtubeId: string; title: string; channel: string | null; note: string; shared: boolean },
) {
  const { error } = await supabase.from('planned_videos').insert({
    day: video.day,
    youtube_id: video.youtubeId,
    title: video.title.slice(0, 300),
    channel: video.channel?.slice(0, 200) || null,
    note: video.note.trim().slice(0, 500) || null,
    shared: video.shared,
  })
  if (error) throw error
}

export async function setVideoWatched(supabase: SupabaseClient, videoId: string, userId: string, watched: boolean) {
  const { error } = watched
    ? await supabase.from('video_watches').insert({ video_id: videoId })
    : await supabase.from('video_watches').delete().eq('video_id', videoId).eq('user_id', userId)
  // Marking twice is fine: the row is already there
  if (error && error.code !== '23505') throw error
}

export async function removeVideo(supabase: SupabaseClient, videoId: string) {
  const { error } = await supabase.from('planned_videos').delete().eq('id', videoId)
  if (error) throw error
}

// The video to show big: today's (the first you haven't watched), else the next one coming,
// else the most recent one this week
export function featuredVideo(videos: WeekVideo[], todayKey: string): WeekVideo | null {
  const today = videos.filter(v => v.day === todayKey)
  if (today.length) return today.find(v => !v.watchedByMe) ?? today[0]
  const next = videos.find(v => v.day > todayKey)
  if (next) return next
  return videos.length ? videos[videos.length - 1] : null
}
