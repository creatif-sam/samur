import type { Metadata } from 'next'
import ConnectApp from '@/components/connect/ConnectApp'

export const metadata: Metadata = { title: 'Connect an app · Mastery', robots: { index: false } }

// Supabase Auth sends people here (Authentication > OAuth Server > Authorization Path)
export default function Page() {
  return <main className="grid min-h-svh place-items-center bg-muted/40 p-6"><ConnectApp /></main>
}
