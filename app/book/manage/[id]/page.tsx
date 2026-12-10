import type { Metadata } from 'next'
import { CalendarCheck, CalendarX2, Clock, MapPin, Phone, Video } from 'lucide-react'
import { translate } from '@/lib/i18n'
import { createServiceClient } from '@/lib/supabase/service'
import { whenText } from '@/lib/booking/email'
import type { BookingRow } from '@/lib/booking/server'
import { videoProvider } from '@/lib/booking/location'
import { CancelBooking } from '@/components/booking/CancelBooking'

// A guest's own booking, from the link in their confirmation email. The secret
// token in that link is the only key: without it the page shows nothing.

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> }

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Mastery', robots: { index: false, follow: false } }

const UUID = /^[0-9a-f-]{36}$/i

export default async function ManageBookingPage({ params, searchParams }: Props) {
  const [{ id }, { t: token = '' }] = await Promise.all([params, searchParams])
  const service = createServiceClient()

  let booking: BookingRow | null = null
  if (UUID.test(id) && UUID.test(token)) {
    const { data } = await service.from('bookings').select('*').eq('id', id).eq('manage_token', token).maybeSingle()
    booking = data as BookingRow | null
  }

  if (!booking) {
    return (
      <Shell>
        <CalendarX2 className="mx-auto h-10 w-10 text-violet-500" />
        <p className="mt-3 text-lg font-bold">Booking not found · Réservation introuvable</p>
        <p className="mt-2 text-sm text-muted-foreground">Check the link in your email. · Vérifie le lien dans ton e-mail.</p>
      </Shell>
    )
  }

  const lang = booking.guest_language === 'fr' ? 'fr' : 'en'
  const t = (text: string, vars?: Record<string, string>) => translate(lang, text, vars)
  const [{ data: page }, { data: profile }] = await Promise.all([
    service.from('booking_pages').select('slug, title, enabled').eq('user_id', booking.host_id).maybeSingle(),
    service.from('profiles').select('name').eq('id', booking.host_id).maybeSingle(),
  ])
  const hostName = (profile?.name as string | null) || 'Mastery'
  const what = (page?.title as string | null) || t('Meeting with {name}', { name: hostName })
  const cancelled = booking.status === 'cancelled'
  const past = new Date(booking.start_at).getTime() < Date.now()
  const bookAgain = page?.enabled && page.slug ? `/book/${page.slug}` : null

  return (
    <Shell>
      {cancelled
        ? <CalendarX2 className="mx-auto h-10 w-10 text-muted-foreground" />
        : <CalendarCheck className="mx-auto h-10 w-10 text-emerald-500" />}
      <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {cancelled ? t('Cancelled') : past ? t('This time has passed') : t('Booked')}
      </p>
      <h1 className="mt-1 text-xl font-bold break-words">{what}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t('With {name}', { name: hostName })}</p>
      <div className="mt-5 rounded-2xl bg-violet-50 px-4 py-3 text-sm font-semibold dark:bg-violet-950/40">
        <Clock className="mx-auto mb-1 h-4 w-4 text-violet-600" />
        <span className={cancelled ? 'line-through opacity-70' : ''}>{whenText(booking, booking.guest_timezone, lang)}</span>
      </div>
      {!cancelled && booking.location_type === 'video' && (
        <div className="mt-3 text-sm">
          <p className="flex items-center justify-center gap-1.5 font-semibold"><Video className="h-4 w-4 text-violet-600" />{t(videoProvider(booking.location_value))}</p>
          {!past && (
            <a href={booking.location_value} target="_blank" rel="noreferrer"
              className="mt-2 inline-flex h-10 items-center justify-center rounded-xl bg-violet-600 px-4 font-bold text-white hover:bg-violet-700">
              {t('Join the call')}
            </a>
          )}
        </div>
      )}
      {!cancelled && booking.location_type === 'phone' && booking.guest_phone && (
        <p className="mt-3 flex items-center justify-center gap-1.5 text-sm text-muted-foreground">
          <Phone className="h-4 w-4 shrink-0 text-violet-600" />{t('{name} will call you on {phone}', { name: hostName, phone: booking.guest_phone })}
        </p>
      )}
      {!cancelled && booking.location_type === 'in_person' && (
        <p className="mt-3 flex items-start justify-center gap-1.5 text-sm text-muted-foreground">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" /><span className="whitespace-pre-line break-words">{booking.location_value}</span>
        </p>
      )}
      {!cancelled && !past && (
        <CancelBooking id={booking.id} token={token} lang={lang} bookAgain={bookAgain} />
      )}
      {cancelled && bookAgain && (
        <a href={bookAgain} className="mt-6 flex h-12 items-center justify-center rounded-2xl bg-violet-600 text-sm font-bold text-white hover:bg-violet-700">
          {t('Book another time')}
        </a>
      )}
    </Shell>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen flex items-center justify-center bg-[#F7F5FB] dark:bg-background p-5">
      <div className="w-full max-w-sm rounded-[2rem] bg-background p-7 text-center shadow-xl">
        {children}
        <p className="mt-6 text-[11px] text-muted-foreground">Mastery</p>
      </div>
    </main>
  )
}
