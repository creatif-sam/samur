import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { cancelAndTell } from '@/lib/booking/cancel'
import type { BookingRow } from '@/lib/booking/server'

// The host cancels one of their bookings; the guest is told by email.
export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const body = await request.json().catch(() => null) as { id?: unknown } | null
  const id = String(body?.id ?? '')
  const service = createServiceClient()
  const { data } = await service.from('bookings').select('*').eq('id', id).eq('host_id', user.id).maybeSingle()
  const booking = data as BookingRow | null
  if (!booking) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  if (booking.status === 'cancelled') return NextResponse.json({ ok: true })

  await cancelAndTell(service, booking, 'host')
  return NextResponse.json({ ok: true })
}
