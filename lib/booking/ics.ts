// A booking as a calendar file (.ics), in UTC so every calendar app places it
// right. Used by the emails and by the visitor's "Add to calendar" button.

import type { BookingRow } from '@/lib/booking/server'

const icsEsc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const icsTime = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '')

// One event as a calendar file; a cancelled one tells the calendar to remove it.
// location is the video link, the address or the number to call.
export function bookingIcs(b: Pick<BookingRow, 'id' | 'start_at' | 'end_at'>, summary: string, description: string, cancelled = false, location = '') {
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mastery//Booking//EN',
    `METHOD:${cancelled ? 'CANCEL' : 'PUBLISH'}`,
    'BEGIN:VEVENT',
    `UID:${b.id}@mastery`,
    `DTSTAMP:${icsTime(new Date().toISOString())}`,
    `DTSTART:${icsTime(new Date(b.start_at).toISOString())}`,
    `DTEND:${icsTime(new Date(b.end_at).toISOString())}`,
    `SUMMARY:${icsEsc(summary)}`,
    description && `DESCRIPTION:${icsEsc(description)}`,
    location && `LOCATION:${icsEsc(location)}`,
    /^https?:\/\//.test(location) && `URL:${location}`,
    `STATUS:${cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].filter(Boolean).join('\r\n') + '\r\n'
}
