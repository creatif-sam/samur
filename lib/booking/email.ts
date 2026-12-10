// Booking emails: the guest's confirmation (with a calendar file and a link to
// cancel), the host's notice of each new booking, and cancellations. Sent with
// Resend when RESEND_API_KEY is set; without it nothing is sent and nothing fails.

import { Resend } from 'resend'
import { translate, type Language } from '@/lib/i18n'
import { FROM_EMAIL } from '@/lib/weekly-summary/send'
import type { BookingPage, BookingRow } from '@/lib/booking/server'
import { bookingIcs } from '@/lib/booking/ics'

const locale = (lang: Language) => (lang === 'fr' ? 'fr-FR' : 'en-GB')

// "Tuesday 15 December 2026, 10:00 – 10:30 (Africa/Accra)"
export function whenText(b: Pick<BookingRow, 'start_at' | 'end_at'>, timeZone: string, lang: Language) {
  const start = new Date(b.start_at)
  const end = new Date(b.end_at)
  const day = start.toLocaleDateString(locale(lang), { timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const time = (d: Date) => d.toLocaleTimeString(locale(lang), { timeZone, hour: '2-digit', minute: '2-digit' })
  return `${day.charAt(0).toUpperCase()}${day.slice(1)}, ${time(start)} – ${time(end)} (${timeZone.replace(/_/g, ' ')})`
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
function layout(title: string, rows: string[], button?: { href: string; label: string }) {
  return `<!doctype html><html><body style="margin:0;background:#F7F5FB;font-family:Arial,Helvetica,sans-serif;color:#1C1A2E">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border-radius:20px;overflow:hidden">
<tr><td style="background:#6D28D9;padding:24px 28px;color:#FFFFFF;font-size:20px;font-weight:bold">${esc(title)}</td></tr>
<tr><td style="padding:24px 28px;font-size:15px;line-height:1.55">${rows.join('')}
${button ? `<p style="margin:24px 0 0"><a href="${esc(button.href)}" style="display:inline-block;background:#6D28D9;color:#FFFFFF;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:12px">${esc(button.label)}</a></p>` : ''}
</td></tr></table>
<p style="font-size:12px;color:#6B6880;margin:16px 0 0">Mastery</p>
</td></tr></table></body></html>`
}

const p = (html: string) => `<p style="margin:0 0 12px">${html}</p>`
const strong = (label: string, value: string) => p(`<b>${esc(label)}</b><br>${esc(value)}`)

export function guestConfirmation(lang: Language, page: BookingPage, b: BookingRow, guestZone: string, manageUrl: string) {
  const t = (s: string, v?: Record<string, string>) => translate(lang, s, v)
  const what = page.title || t('Meeting with {name}', { name: page.host_name })
  return {
    subject: t('Booked: {what}', { what }),
    html: layout(t('Your time is booked'), [
      p(esc(t('Hi {name}, your time with {host} is confirmed.', { name: b.guest_name, host: page.host_name }))),
      strong(t('What'), what),
      strong(t('When'), whenText(b, guestZone, lang)),
      b.note ? strong(t('Your note'), b.note) : '',
      p(esc(t('The calendar file attached adds it to your calendar.'))),
    ], { href: manageUrl, label: t('Cancel this booking') }),
    ics: bookingIcs(b, what, b.note),
  }
}

export function hostNotice(lang: Language, page: BookingPage, b: BookingRow, plannerUrl: string) {
  const t = (s: string, v?: Record<string, string>) => translate(lang, s, v)
  return {
    subject: t('New booking: {name}', { name: b.guest_name }),
    html: layout(t('{name} booked a time with you', { name: b.guest_name }), [
      strong(t('When'), whenText(b, page.timezone, lang)),
      strong(t('Email'), b.guest_email),
      b.note ? strong(t('Their note'), b.note) : '',
      p(esc(t('It’s in your planner. You can cancel it from the booking page settings.'))),
    ], { href: plannerUrl, label: t('Open my planner') }),
    ics: bookingIcs(b, `${b.guest_name}${page.title ? ` · ${page.title}` : ''}`, b.note),
  }
}

export function cancellationNotice(lang: Language, page: BookingPage, b: BookingRow, to: 'host' | 'guest', zone: string) {
  const t = (s: string, v?: Record<string, string>) => translate(lang, s, v)
  const other = to === 'host' ? b.guest_name : page.host_name
  return {
    subject: t('Cancelled: {when}', { when: whenText(b, zone, lang) }),
    html: layout(t('Booking cancelled'), [
      p(esc(t('{name} cancelled this booking.', { name: to === 'host' ? b.guest_name : page.host_name }))),
      strong(t('When'), whenText(b, zone, lang)),
      to === 'guest' ? p(esc(t('You can book another time on {name}’s page.', { name: other }))) : '',
    ]),
    ics: bookingIcs(b, page.title || other, '', true),
  }
}

export async function sendBookingEmail(to: string, mail: { subject: string; html: string; ics?: string }, cancelled = false) {
  if (!process.env.RESEND_API_KEY) return false
  try {
    const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
      from: FROM_EMAIL(),
      to,
      subject: mail.subject,
      html: mail.html,
      attachments: mail.ics ? [{ filename: cancelled ? 'cancelled.ics' : 'booking.ics', content: Buffer.from(mail.ics).toString('base64') }] : undefined,
    })
    if (error) { console.error('Booking email failed:', error.message); return false }
    return true
  } catch (err) {
    console.error('Booking email failed:', err)
    return false
  }
}
