import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { notify } from '@/lib/push-notifications'
import { translate } from '@/lib/i18n'
import { requestOrigin } from '@/lib/cardServer'
import { cleanGuest, validZone } from '@/lib/booking/slots'
import { cleanGuestPhone } from '@/lib/booking/location'
import { createBooking, hostContact, loadBookingPage, loadSlots } from '@/lib/booking/server'
import { guestConfirmation, hostNotice, sendBookingEmail, whenText } from '@/lib/booking/email'

// The public booking route. GET: the free times (so the page can refresh them).
// POST: book one. Visitors aren't signed in; everything runs with the service role
// and only free times or the visitor's own booking ever go back.

const MAX_PER_GUEST = 3 // upcoming bookings one email can hold with one host

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const service = createServiceClient()
  const page = await loadBookingPage(service, slug)
  if (!page) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  return NextResponse.json({ slots: await loadSlots(service, page) }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const body = await request.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ error: 'invalid' }, { status: 400 })
  // A field people never see: only robots fill it in
  if (body.website) return NextResponse.json({ error: 'invalid' }, { status: 400 })

  const guest = cleanGuest(body)
  if (!guest || typeof body.start !== 'string') return NextResponse.json({ error: 'invalid' }, { status: 400 })
  const timezone = typeof body.timezone === 'string' && validZone(body.timezone) ? body.timezone : 'UTC'
  const language = body.lang === 'fr' ? 'fr' as const : 'en' as const

  const service = createServiceClient()
  const page = await loadBookingPage(service, slug)
  if (!page) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  // A phone call needs the number to call
  const phone = page.location_type === 'phone' ? cleanGuestPhone(body.phone) : ''
  if (page.location_type === 'phone' && !phone) return NextResponse.json({ error: 'phone' }, { status: 400 })

  const { count } = await service.from('bookings').select('id', { count: 'exact', head: true })
    .eq('host_id', page.user_id).eq('guest_email', guest.email).eq('status', 'confirmed')
    .gte('start_at', new Date().toISOString())
  if ((count ?? 0) >= MAX_PER_GUEST) return NextResponse.json({ error: 'too_many' }, { status: 429 })

  // The length they picked; an older page without a choice uses its one length
  const duration = Number(body.duration) || page.duration_minutes
  const result = await createBooking(service, page, body.start, duration, { ...guest, phone, timezone, language })
  if (!result.ok) {
    return NextResponse.json({ error: result.reason }, { status: result.reason === 'taken' ? 409 : 500 })
  }
  const booking = result.booking
  // The address the visitor used, so email links don't point at a protected deployment address
  const origin = await requestOrigin()
  const manageUrl = `${origin}/book/manage/${booking.id}?t=${booking.manage_token}`
  const plannerPath = `/protected/planner/day?date=${booking.day}`

  // The host hears straight away: in the app and by email
  const host = await hostContact(service, page.user_id)
  const ht = (s: string, v?: Record<string, string>) => translate(host.lang, s, v)
  const [, , emailed] = await Promise.all([
    notify({
      userId: page.user_id,
      type: 'booking',
      title: ht('📅 {name} booked a time with you', { name: booking.guest_name }),
      body: whenText(booking, page.timezone, host.lang),
      url: plannerPath,
      tag: `booking-${booking.id}`,
    }).catch(err => console.error('Booking push failed:', err)),
    host.email ? sendBookingEmail(host.email, hostNotice(host.lang, page, booking, `${origin}${plannerPath}`)) : null,
    sendBookingEmail(booking.guest_email, guestConfirmation(language, page, booking, timezone, manageUrl)),
  ])

  return NextResponse.json({
    booking: { id: booking.id, start_at: booking.start_at, end_at: booking.end_at, manage_url: manageUrl, emailed: Boolean(emailed),
      location: { type: booking.location_type, value: booking.location_value } },
  })
}
