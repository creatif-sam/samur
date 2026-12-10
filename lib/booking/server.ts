// Booking pages on the server: the public page, the booking route and cancellations
// all go through here. They read the host's planner with the service role, so a
// visitor only ever receives free times, never an event.

import type { SupabaseClient } from '@supabase/supabase-js'
import { addDays } from '@/lib/dates'
import { expandDays, formatMinutes, parseMinutes, type PlannerDayRow, type PlannerTask } from '@/lib/planner/tasks'
import { fetchRecurringRows } from '@/lib/planner/queries'
import { addTaskToDay } from '@/lib/planner/addTask'
import { cleanPlace, type LocationType } from '@/lib/booking/location'
import {
  DEFAULT_BOOKING, bookingWindow, freeSlots, isSlug, offeredDurations, utcToZoned,
  type BookingSettings, type BusyDay,
} from '@/lib/booking/slots'

export interface BookingPage extends BookingSettings {
  user_id: string
  host_name: string
  avatar_url: string | null
}

export interface BookingRow {
  id: string
  host_id: string
  start_at: string
  end_at: string
  day: string
  start_minutes: number
  end_minutes: number
  guest_name: string
  guest_email: string
  guest_phone: string
  note: string
  location_type: LocationType
  location_value: string
  guest_timezone: string
  guest_language: 'en' | 'fr'
  status: 'confirmed' | 'cancelled'
  cancelled_by: 'host' | 'guest' | null
  task_id: string | null
  manage_token: string
  created_at: string
}


// A published page by its link; null when it doesn't exist or is switched off
export async function loadBookingPage(service: SupabaseClient, slug: string): Promise<BookingPage | null> {
  const key = slug.toLowerCase()
  if (!isSlug(key)) return null
  const { data, error } = await service.from('booking_pages').select('*').eq('slug', key).maybeSingle()
  if (error) console.error('Booking page read failed:', error.message)
  if (!data || !data.enabled) return null
  const { data: profile } = await service.from('profiles').select('name, avatar_url').eq('id', data.user_id).maybeSingle()
  const durations = offeredDurations(data)
  return {
    ...DEFAULT_BOOKING,
    ...data,
    durations,
    duration_minutes: durations.includes(data.duration_minutes) ? data.duration_minutes : durations[0],
    weekdays: Array.isArray(data.weekdays) ? data.weekdays : DEFAULT_BOOKING.weekdays,
    // A setting that doesn't hold up (say a video choice with no link) means "agreed later"
    ...toPlaceFields(cleanPlace(data.location_type, data.location_value)),
    host_name: (profile?.name as string | null) || 'Mastery',
    avatar_url: (profile?.avatar_url as string | null) ?? null,
  } as BookingPage
}

const toPlaceFields = (place: ReturnType<typeof cleanPlace>) =>
  ({ location_type: place?.type ?? 'none', location_value: place?.value ?? '' })

// The host's events and confirmed bookings on every day people can book
async function busyDays(service: SupabaseClient, page: BookingPage, now: Date): Promise<BusyDay[]> {
  const { from, to } = bookingWindow(page, now)
  // A day before the window too: an event running past midnight blocks the next morning
  const start = addDays(from, -1)
  const [{ data: rows, error }, recurringRows, { data: booked }] = await Promise.all([
    service.from('planner_days').select('day, user_id, tasks, completed_task_ids')
      .eq('user_id', page.user_id).gte('day', start).lte('day', to),
    fetchRecurringRows(service, [page.user_id], to),
    service.from('bookings').select('day, start_minutes, end_minutes')
      .eq('host_id', page.user_id).eq('status', 'confirmed').gte('day', start).lte('day', to),
  ])
  if (error) throw error
  const days = expandDays({ userId: page.user_id, rows: (rows ?? []) as PlannerDayRow[], recurringRows, from: start, to })
  return days.map((d, i) => {
    // The planner's own copy of a booking is already in `booked`
    const tasks: Pick<PlannerTask, 'start' | 'end'>[] = d.tasks.filter(t => !t.id.startsWith('booking-'))
    const prev = days[i - 1]
    if (prev) {
      for (const t of prev.tasks) {
        const s = parseMinutes(t.start)
        const e = parseMinutes(t.end)
        if (e <= s && e > 0) tasks.push({ start: '00:00', end: t.end }) // the part after midnight
      }
    }
    return {
      day: d.day,
      tasks,
      booked: (booked ?? []).filter(b => b.day === d.day).map(b => ({ start: b.start_minutes, end: b.end_minutes })),
    }
  })
}

// The free start times for each length the page offers, keyed by minutes
export async function loadSlots(service: SupabaseClient, page: BookingPage, now = new Date()) {
  const days = await busyDays(service, page, now)
  const out: Record<number, string[]> = {}
  for (const d of page.durations) out[d] = freeSlots(days, { ...page, duration_minutes: d }, now)
  return out
}

export type CreateResult =
  | { ok: true; booking: BookingRow }
  | { ok: false; reason: 'taken' | 'failed' }

// Books a slot: checks it is still free, stores the booking (the unique index stops
// two people taking the same start), then adds it to the host's planner.
export async function createBooking(
  service: SupabaseClient,
  page: BookingPage,
  startIso: string,
  duration: number,
  guest: { name: string; email: string; phone: string; note: string; timezone: string; language: 'en' | 'fr' },
): Promise<CreateResult> {
  if (!page.durations.includes(duration)) return { ok: false, reason: 'failed' }
  const slots = (await loadSlots(service, page))[duration] ?? []
  const start = new Date(startIso)
  if (Number.isNaN(start.getTime()) || !slots.includes(start.toISOString())) return { ok: false, reason: 'taken' }

  const end = new Date(start.getTime() + duration * 60000)
  const local = utcToZoned(start, page.timezone)
  const taskId = `booking-${crypto.randomUUID()}`
  const { data, error } = await service.from('bookings').insert({
    host_id: page.user_id,
    start_at: start.toISOString(),
    end_at: end.toISOString(),
    day: local.day,
    start_minutes: local.minutes,
    end_minutes: local.minutes + duration,
    guest_name: guest.name,
    guest_email: guest.email,
    guest_phone: guest.phone,
    location_type: page.location_type,
    location_value: page.location_value,
    note: guest.note,
    guest_timezone: guest.timezone,
    guest_language: guest.language,
    task_id: taskId,
  }).select('*').single()
  if (error) {
    if (error.code === '23505') return { ok: false, reason: 'taken' }
    console.error('Booking insert failed:', error.message)
    return { ok: false, reason: 'failed' }
  }

  const endMinutes = (local.minutes + duration) % 1440
  const task: PlannerTask = {
    id: taskId,
    text: `📅 ${guest.name}${page.title ? ` · ${page.title}` : ''}${page.location_type === 'phone' && guest.phone ? ` · 📞 ${guest.phone}` : ''}`,
    start: formatMinutes(local.minutes),
    end: formatMinutes(endMinutes),
    completed: false,
    visibility: 'private',
    reminder: 15,
  }
  try {
    await addTaskToDay(service, page.user_id, local.day, task)
  } catch (err) {
    // The booking still holds the time; only the planner copy is missing
    console.error('Booking added, but not to the planner:', err)
  }
  return { ok: true, booking: data as BookingRow }
}

// Cancels a booking and takes it out of the host's planner
export async function cancelBooking(service: SupabaseClient, booking: BookingRow, by: 'host' | 'guest') {
  const { error } = await service.from('bookings')
    .update({ status: 'cancelled', cancelled_by: by })
    .eq('id', booking.id).eq('status', 'confirmed')
  if (error) throw error
  if (!booking.task_id) return
  const { data: row } = await service.from('planner_days').select('tasks')
    .eq('user_id', booking.host_id).eq('day', booking.day).maybeSingle()
  const tasks = Array.isArray(row?.tasks) ? (row.tasks as PlannerTask[]) : []
  if (tasks.some(t => t.id === booking.task_id)) {
    await service.from('planner_days').update({ tasks: tasks.filter(t => t.id !== booking.task_id) })
      .eq('user_id', booking.host_id).eq('day', booking.day)
  }
}

// The host's email and language, for their notice
export async function hostContact(service: SupabaseClient, hostId: string) {
  const { data } = await service.auth.admin.getUserById(hostId)
  const meta = (data?.user?.user_metadata ?? {}) as { language?: string }
  return { email: data?.user?.email ?? null, lang: meta.language === 'fr' ? 'fr' as const : 'en' as const }
}
