import { NextResponse } from 'next/server'
import { Resend } from 'resend'
import { createServiceClient } from '@/lib/supabase/service'
import { sendTimeMoneyEmail } from '@/lib/time-money/send'
import type { SummaryUser } from '@/lib/weekly-summary/stats'

// Sunday email: where last week's time and money went, with straight talk when the
// plan wasn't kept, nothing was planned, money wasn't logged or the budget slipped.
// Called by GitHub Actions. It only sends on Sundays (UTC), so a manual run of every
// job on another day sends nothing; ?force=1 overrides.
export async function GET(request: Request) {
  try {
    const cronSecret = process.env.CRON_SECRET
    if (!cronSecret) return NextResponse.json({ error: 'CRON_SECRET not configured' }, { status: 503 })
    if (request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const force = new URL(request.url).searchParams.get('force') === '1'
    if (new Date().getUTCDay() !== 0 && !force) return NextResponse.json({ ok: true, skipped: 'only on Sundays' })
    if (!process.env.RESEND_API_KEY) return NextResponse.json({ error: 'RESEND_API_KEY not configured' }, { status: 503 })

    const resend = new Resend(process.env.RESEND_API_KEY)
    const service = createServiceClient()

    const users: SummaryUser[] = []
    for (let page = 1; ; page++) {
      const { data, error } = await service.auth.admin.listUsers({ page, perPage: 200 })
      if (error) {
        console.error('Error fetching users:', error)
        return NextResponse.json({ ok: false, error: 'Failed to fetch users' }, { status: 500 })
      }
      users.push(...data.users)
      if (data.users.length < 200) break
    }

    // People who switched this email off in notification settings. Before the column
    // exists the query fails and nobody is skipped.
    const { data: optedOut } = await service.from('notification_preferences').select('user_id').eq('time_money_email', false)
    const skip = new Set((optedOut ?? []).map(p => p.user_id))

    let sent = 0
    const failed: { user: string; error: string }[] = []
    for (const user of users) {
      if (!user.email || skip.has(user.id)) continue
      const result = await sendTimeMoneyEmail(resend, service, user)
      if (result.ok) sent++
      else {
        console.error(`Time and money email failed for ${user.id}:`, result.error)
        failed.push({ user: user.id, error: result.error })
      }
    }

    return NextResponse.json({ ok: failed.length === 0, sent, skipped: skip.size, failed }, { status: failed.length ? 502 : 200 })
  } catch (err) {
    console.error('Time and money email cron error:', err)
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : 'Unknown error' }, { status: 500 })
  }
}
