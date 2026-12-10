// Where a booked meeting happens: a video link, a phone call (the host calls the
// visitor on the number they give), in person at an address, or agreed later.
// Pure functions, used by the page, the settings, the emails and the calendar file.

import { normalizePhone, normalizeWebsite } from '@/lib/card'

export type LocationType = 'none' | 'video' | 'phone' | 'in_person'
export const LOCATION_TYPES: LocationType[] = ['video', 'phone', 'in_person', 'none']

export interface MeetingPlace { type: LocationType; value: string }

export const isLocationType = (v: unknown): v is LocationType =>
  v === 'none' || v === 'video' || v === 'phone' || v === 'in_person'

// "Google Meet", "Zoom", "Microsoft Teams", or plain "Video call" for any other link
export function videoProvider(url: string) {
  let host = ''
  try { host = new URL(url).hostname.toLowerCase() } catch { return 'Video call' }
  if (host === 'meet.google.com') return 'Google Meet'
  if (host === 'zoom.us' || host.endsWith('.zoom.us')) return 'Zoom'
  if (host.endsWith('teams.microsoft.com') || host.endsWith('teams.live.com')) return 'Microsoft Teams'
  if (host.endsWith('whereby.com')) return 'Whereby'
  if (host === 'wa.me' || host.endsWith('whatsapp.com')) return 'WhatsApp'
  return 'Video call'
}

// The host's setting, cleaned. A video needs a web link and in person an address;
// a phone call and "agreed later" keep no value.
export function cleanPlace(type: unknown, value: unknown): MeetingPlace | null {
  if (!isLocationType(type)) return null
  const raw = String(value ?? '').trim().slice(0, 500)
  if (type === 'video') {
    const url = normalizeWebsite(raw)
    try {
      const u = new URL(url)
      if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null
    } catch { return null }
    return { type, value: url }
  }
  if (type === 'in_person') return raw ? { type, value: raw.replace(/[ \t]+/g, ' ') } : null
  return { type, value: '' }
}

// A visitor's phone number: + and digits, 7 to 15 of them; '' when it isn't one
export function cleanGuestPhone(raw: unknown) {
  const phone = normalizePhone(String(raw ?? '').slice(0, 40))
  const digits = phone.replace(/\D/g, '').length
  return digits >= 7 && digits <= 15 ? phone : ''
}

// The calendar event's LOCATION: the link, the address or the number to call
export function calendarLocation(place: MeetingPlace, guestPhone = '') {
  if (place.type === 'phone') return guestPhone
  return place.value
}
