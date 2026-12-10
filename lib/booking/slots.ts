// Booking pages: the settings, and the free times people can book.
//
// Everything here works in the host's own time zone: the planner stores events as
// "HH:MM" on a host's day. A slot leaves this file as an exact instant (ISO, UTC),
// so the public page can show it in the visitor's own time zone.

import { addDays, parseDateKey } from '@/lib/dates'
import { taskSpan, type PlannerTask } from '@/lib/planner/tasks'
import type { LocationType } from '@/lib/booking/location'

export interface BookingSettings {
  enabled: boolean
  slug: string
  title: string
  intro: string
  duration_minutes: number  // the length shown first
  durations: number[]       // the lengths a visitor can pick from
  from_minutes: number
  to_minutes: number
  weekdays: number[]        // 0 = Sunday … 6 = Saturday
  buffer_minutes: number    // kept free before and after each event
  min_notice_hours: number  // nobody books a slot that starts sooner than this
  days_ahead: number        // how far ahead people can book
  timezone: string
  location_type: LocationType // where the meeting happens
  location_value: string      // the video link or the address
}

export const DEFAULT_BOOKING: Omit<BookingSettings, 'slug'> = {
  enabled: false,
  title: '',
  intro: '',
  duration_minutes: 30,
  durations: [30, 60],
  from_minutes: 9 * 60,
  to_minutes: 17 * 60,
  weekdays: [1, 2, 3, 4, 5],
  buffer_minutes: 0,
  min_notice_hours: 12,
  days_ahead: 30,
  timezone: 'UTC',
  location_type: 'none',
  location_value: '',
}

export const DURATIONS = [15, 30, 45, 60, 90, 120]
export const BUFFERS = [0, 10, 15, 30]
export const NOTICES = [0, 2, 12, 24, 48]
export const HORIZONS = [7, 14, 30, 60]

// ── Links ──

const SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/

export const isSlug = (s: string) => SLUG.test(s)

// "Samuel Gyasi" → "samuel-gyasi"; accents dropped, anything else becomes a dash
export function slugify(raw: string) {
  const s = raw.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/g, '')
  return s.length >= 3 ? s : `${s || 'book'}-${Math.random().toString(36).slice(2, 6)}`
}

// ── Time zones ──

// Minutes the zone is ahead of UTC at that instant (Accra 0, Paris 60 or 120)
export function zoneOffset(at: Date, timeZone: string) {
  try {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(at).map(p => [p.type, p.value]))
    const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second)
    return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60000)
  } catch {
    return 0
  }
}

// The exact instant of a time on a day, as a clock in that zone shows it
export function zonedToUtc(dateKey: string, minutes: number, timeZone: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number)
  const wall = Date.UTC(y, m - 1, d, 0, minutes)
  let at = wall - zoneOffset(new Date(wall), timeZone) * 60000
  // Near a clock change the first guess can be an hour off: check it once more
  at = wall - zoneOffset(new Date(at), timeZone) * 60000
  return new Date(at)
}

// The day and minutes a clock in that zone shows at an instant
export function utcToZoned(at: Date, timeZone: string) {
  const local = new Date(at.getTime() + zoneOffset(at, timeZone) * 60000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return {
    day: `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}`,
    minutes: local.getUTCHours() * 60 + local.getUTCMinutes(),
  }
}

export const validZone = (tz: string) => {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true } catch { return false }
}

// The lengths a page offers, shortest first; the single length of an older page otherwise
export function offeredDurations(settings: Pick<BookingSettings, 'duration_minutes'> & { durations?: number[] | null }) {
  const list = (Array.isArray(settings.durations) ? settings.durations : [])
    .filter(d => Number.isInteger(d) && d >= 10 && d <= 240)
  const unique = [...new Set(list.length ? list : [settings.duration_minutes])]
  return unique.sort((a, b) => a - b)
}

// ── Free slots ──

export interface BusyDay {
  day: string                                         // the host's date
  tasks: Pick<PlannerTask, 'start' | 'end'>[]         // planner events
  booked: { start: number; end: number }[]            // confirmed bookings, in minutes
}

// The first and last host days a booking can fall on
export function bookingWindow(settings: Pick<BookingSettings, 'days_ahead' | 'timezone'>, now = new Date()) {
  const today = utcToZoned(now, settings.timezone).day
  return { from: today, to: addDays(today, settings.days_ahead - 1) }
}

// Every start time someone can book, as ISO instants, earliest first. A slot fits
// inside the offered hours, on an offered weekday, clear of every event and
// booking (with the buffer around them), and starts after the notice period.
export function freeSlots(days: BusyDay[], settings: BookingSettings, now = new Date()): string[] {
  const { duration_minutes: length, buffer_minutes: buffer, timezone } = settings
  const step = Math.min(length, 30)
  const earliest = now.getTime() + settings.min_notice_hours * 3600_000
  const { from, to } = bookingWindow(settings, now)
  const out: string[] = []

  for (const d of [...days].sort((a, b) => a.day.localeCompare(b.day))) {
    if (d.day < from || d.day > to) continue
    if (!settings.weekdays.includes(parseDateKey(d.day).getDay())) continue
    const busy = [...d.tasks.map(taskSpan), ...d.booked]
      .map(b => ({ start: b.start - buffer, end: b.end + buffer }))
    for (let start = settings.from_minutes; start + length <= settings.to_minutes; start += step) {
      const end = start + length
      if (busy.some(b => b.start < end && b.end > start)) continue
      const at = zonedToUtc(d.day, start, timezone)
      if (at.getTime() < earliest) continue
      out.push(at.toISOString())
    }
  }
  return out
}

// ── The visitor's side ──

// Slots grouped by the visitor's own date ("YYYY-MM-DD" in their zone)
export function slotsByDay(slots: string[], timeZone: string) {
  const byDay = new Map<string, string[]>()
  for (const s of slots) {
    const { day } = utcToZoned(new Date(s), timeZone)
    const list = byDay.get(day)
    if (list) list.push(s)
    else byDay.set(day, [s])
  }
  return byDay
}

// A guest's details, cleaned; null when something is missing or wrong
export function cleanGuest(input: { name?: unknown; email?: unknown; note?: unknown }) {
  const name = String(input.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 120)
  const email = String(input.email ?? '').trim().toLowerCase().slice(0, 254)
  const note = String(input.note ?? '').trim().slice(0, 1000)
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null
  return { name, email, note }
}
