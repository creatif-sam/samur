import type { SupabaseClient } from '@supabase/supabase-js'
import { Resend } from 'resend'
import { FROM_EMAIL, SITE_URL, type SendOutcome } from '@/lib/weekly-summary/send'
import type { SummaryUser } from '@/lib/weekly-summary/stats'
import { buildTimeMoneyEmail } from './email'
import { collectTimeMoney } from './stats'

// Builds one person's time and money email and sends it. Resend reports a rejected
// send in `error` instead of throwing, so that is checked explicitly.
export async function sendTimeMoneyEmail(resend: Resend, service: SupabaseClient, user: SummaryUser): Promise<SendOutcome> {
  if (!user.email) return { ok: false, error: 'No email address on the account' }
  try {
    const appUrl = SITE_URL()
    const data = await collectTimeMoney(service, user)
    const { subject, html, text } = buildTimeMoneyEmail(data, appUrl)
    const { data: sent, error } = await resend.emails.send({
      from: FROM_EMAIL(),
      to: user.email,
      subject,
      html,
      text,
      headers: { 'List-Unsubscribe': `<${appUrl}/protected/profile>` },
    })
    if (error) return { ok: false, error: `${error.name}: ${error.message}` }
    return { ok: true, id: sent?.id }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unknown error' }
  }
}
