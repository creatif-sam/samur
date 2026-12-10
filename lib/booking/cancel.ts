import type { SupabaseClient } from '@supabase/supabase-js'
import { notify } from '@/lib/push-notifications'
import { translate } from '@/lib/i18n'
import { DEFAULT_BOOKING } from '@/lib/booking/slots'
import { cancelBooking, hostContact, type BookingPage, type BookingRow } from '@/lib/booking/server'
import { cancellationNotice, sendBookingEmail, whenText } from '@/lib/booking/email'

// Cancels a booking and tells the other side: the guest by email when the host
// cancels; the host in the app and by email when the guest does.
export async function cancelAndTell(service: SupabaseClient, booking: BookingRow, by: 'host' | 'guest') {
  await cancelBooking(service, booking, by)

  const [{ data: settings }, { data: profile }] = await Promise.all([
    service.from('booking_pages').select('slug, title, timezone').eq('user_id', booking.host_id).maybeSingle(),
    service.from('profiles').select('name, avatar_url').eq('id', booking.host_id).maybeSingle(),
  ])
  const page = {
    ...DEFAULT_BOOKING,
    ...(settings ?? {}),
    user_id: booking.host_id,
    slug: settings?.slug ?? '',
    host_name: (profile?.name as string | null) || 'Mastery',
    avatar_url: null,
  } as BookingPage

  if (by === 'host') {
    await sendBookingEmail(booking.guest_email,
      cancellationNotice(booking.guest_language, page, booking, 'guest', booking.guest_timezone), true)
    return
  }
  const host = await hostContact(service, booking.host_id)
  await Promise.all([
    notify({
      userId: booking.host_id,
      type: 'booking',
      title: translate(host.lang, '{name} cancelled their booking', { name: booking.guest_name }),
      body: whenText(booking, page.timezone, host.lang),
      url: `/protected/planner/day?date=${booking.day}`,
      tag: `booking-${booking.id}`,
    }).catch(err => console.error('Booking push failed:', err)),
    host.email ? sendBookingEmail(host.email, cancellationNotice(host.lang, page, booking, 'host', page.timezone), true) : null,
  ])
}
