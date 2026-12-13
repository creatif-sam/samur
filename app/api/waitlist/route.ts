import { NextResponse } from 'next/server'
import { Resend } from 'resend'
import { createServiceClient } from '@/lib/supabase/service'
import { requestOrigin } from '@/lib/cardServer'
import { FROM_EMAIL } from '@/lib/weekly-summary/send'
import { cleanSignup, welcomeEmail } from '@/lib/waitlist'

// Someone joins the launch waitlist. Visitors aren't signed in, so this runs with
// the service role. Joining twice answers the same as joining once, so nobody can
// use this page to find out who is on the list. Only a new address gets the
// welcome email, so the page can't be used to mail one person again and again.

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ error: 'invalid' }, { status: 400 })
  // A field people never see: only robots fill it in
  if (body.website) return NextResponse.json({ error: 'invalid' }, { status: 400 })

  const signup = cleanSignup(body)
  if (!signup) return NextResponse.json({ error: 'invalid' }, { status: 400 })
  const language = body.lang === 'fr' ? 'fr' as const : 'en' as const

  const { error } = await createServiceClient().from('waitlist').insert({ ...signup, language })
  if (error) {
    // Already on the list
    if (error.code === '23505') return NextResponse.json({ ok: true })
    console.error('Waitlist join failed:', error.message)
    return NextResponse.json({ error: 'failed' }, { status: 500 })
  }

  if (process.env.RESEND_API_KEY) {
    // The address the visitor used, so the email names the app's own domain
    const mail = welcomeEmail(language, signup.name, await requestOrigin())
    try {
      const { error: sendError } = await new Resend(process.env.RESEND_API_KEY).emails.send({
        from: FROM_EMAIL(), to: signup.email, subject: mail.subject, html: mail.html,
      })
      if (sendError) console.error('Waitlist email failed:', sendError.message)
    } catch (err) {
      console.error('Waitlist email failed:', err)
    }
  }

  return NextResponse.json({ ok: true })
}
