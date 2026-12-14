import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

// The title and channel of a YouTube video, for planning it in the Library Feed. The browser
// can't ask YouTube directly (it doesn't allow cross-site requests), so this asks for it.
// Only the 11-character id is taken from the caller: the YouTube address is built here.
export async function GET(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const id = new URL(request.url).searchParams.get('id') ?? ''
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return NextResponse.json({ error: 'Not a YouTube video' }, { status: 400 })

  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`,
      { signal: AbortSignal.timeout(6000), next: { revalidate: 86400 } },
    )
    // Private, removed or embedding turned off: YouTube answers 401, 403 or 404
    if (!res.ok) return NextResponse.json({ error: 'Video not found' }, { status: 404 })
    const data = (await res.json()) as { title?: unknown; author_name?: unknown }
    return NextResponse.json({
      title: typeof data.title === 'string' ? data.title.slice(0, 300) : '',
      channel: typeof data.author_name === 'string' ? data.author_name.slice(0, 200) : null,
    })
  } catch {
    return NextResponse.json({ error: 'YouTube did not answer' }, { status: 502 })
  }
}
