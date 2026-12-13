import type { Metadata } from 'next'
import { translate } from '@/lib/i18n'
import { visitorLanguage } from '@/lib/cardServer'
import { launchDate } from '@/lib/waitlist'
import { WaitlistClient } from '@/components/waitlist/WaitlistClient'

// The public app waitlist at /waitlist: a countdown to the Android and iPhone
// launch and a short form to leave a name and email. Open to everyone and meant
// to be shared.

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const lang = await visitorLanguage()
  const title = translate(lang, 'Join the Mastery waitlist')
  const description = translate(lang, 'The Mastery app for Android and iPhone launches on {date}. Join the waitlist and we will email you the day it launches.', { date: launchDate(lang) })
  return { title, description, openGraph: { title, description, siteName: 'Mastery', type: 'website' } }
}

export default async function WaitlistPage() {
  return <WaitlistClient initialLang={await visitorLanguage()} />
}
