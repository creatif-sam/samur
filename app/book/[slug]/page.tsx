import type { Metadata } from 'next'
import { CalendarX2 } from 'lucide-react'
import { translate } from '@/lib/i18n'
import { createServiceClient } from '@/lib/supabase/service'
import { visitorLanguage } from '@/lib/cardServer'
import { loadBookingPage, loadSlots } from '@/lib/booking/server'
import { videoProvider } from '@/lib/booking/location'
import { BookingClient } from '@/components/booking/BookingClient'

// The public booking page at /book/<link>: anyone with the link picks one of the
// host's free times and books it. Visitors aren't signed in, so the page reads
// with the service role and hands the browser free times only, never an event.

type Props = { params: Promise<{ slug: string }> }

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const [page, lang] = await Promise.all([loadBookingPage(createServiceClient(), slug), visitorLanguage()])
  const robots = { index: false, follow: false }
  if (!page) return { title: 'Mastery', robots }
  const title = page.title || translate(lang, 'Book a time with {name}', { name: page.host_name })
  const description = page.intro || translate(lang, 'Pick a time that suits you, in your own time zone.')
  return { title, description, robots, openGraph: { title, description, siteName: 'Mastery' } }
}

export default async function BookPage({ params }: Props) {
  const { slug } = await params
  const service = createServiceClient()
  const [page, lang] = await Promise.all([loadBookingPage(service, slug), visitorLanguage()])

  if (!page) {
    const t = (text: string) => translate(lang, text)
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#F7F5FB] dark:bg-background p-6">
        <div className="w-full max-w-sm rounded-3xl bg-background p-8 text-center shadow-sm">
          <CalendarX2 className="mx-auto h-10 w-10 text-violet-500" />
          <p className="mt-3 text-lg font-bold">{t('This booking page is not available')}</p>
          <p className="mt-2 text-sm text-muted-foreground">{t('The link may be wrong, or bookings are switched off for now.')}</p>
        </div>
      </main>
    )
  }

  let slots: Record<number, string[]> = {}
  try {
    slots = await loadSlots(service, page)
  } catch (err) {
    console.error('Booking slots failed:', err)
  }

  return (
    <BookingClient
      slug={page.slug}
      lang={lang}
      host={{ name: page.host_name, avatar: page.avatar_url }}
      title={page.title}
      intro={page.intro}
      durations={page.durations}
      duration={page.duration_minutes}
      initialSlots={slots}
      place={{
        type: page.location_type,
        label: page.location_type === 'video' ? videoProvider(page.location_value)
          : page.location_type === 'in_person' ? page.location_value : '',
      }}
    />
  )
}
