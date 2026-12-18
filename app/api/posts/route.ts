import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { detectMentions, mentionsName } from '@/lib/mentions'
import { notify } from '@/lib/push-notifications'
import { cleanPostImages } from '@/lib/postImages'

export async function POST(req: Request) {
  try {
    const supabase = await createClient()
    
    // 1. Verify Authentication
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await req.json()
    const content = typeof body.content === 'string' ? body.content.trim() : ''
    const visibility: 'private' | 'shared' = body.visibility === 'private' ? 'private' : 'shared'
    // Photos must be in the poster's own folder of this project's bucket
    const imageUrls = cleanPostImages(body.image_urls, process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', user.id)
    if (!content && !imageUrls.length) return NextResponse.json({ error: 'Write something or add a photo first' }, { status: 400 })

    // 2. Fetch Partner ID for the notification
    const { data: profile } = await supabase
      .from('profiles')
      .select('partner_id, name')
      .eq('id', user.id)
      .single()

    const partnerId = profile?.partner_id

    // 3. Insert Post (Satisfying all NOT NULL constraints)
    const { data: post, error: dbError } = await supabase
      .from('posts')
      .insert({
        content,
        visibility,
        author_id: user.id, // Mandatory column in your schema
        user_id: user.id,   // Included for consistency
        partner_id: visibility === 'shared' ? partnerId : null,
        // Only sent with photos, so text posts still work before the photo migration is run
        ...(imageUrls.length ? { image_urls: imageUrls } : {}),
      })
      .select()
      .single()

    if (dbError && /image_urls/.test(dbError.message)) {
      return NextResponse.json({ error: 'Photos need a quick database update first (the post photos migration). Post without the photo for now.' }, { status: 400 })
    }
    if (dbError) {
      console.error("❌ Database Insert Error:", dbError.message)
      return NextResponse.json({ error: dbError.message }, { status: 500 })
    }

    const userName = profile?.name || user.user_metadata?.name || 'Your partner'

    // Was the partner @mentioned? Only a shared post can be read by them
    let partnerMentioned = false
    const mentions = detectMentions(content)
    if (mentions.length > 0 && partnerId && visibility === 'shared') {
      const { data: partnerProfile } = await supabase.from('profiles').select('name').eq('id', partnerId).maybeSingle()
      partnerMentioned = mentionsName(mentions, partnerProfile?.name)
    }

    // 4. Trigger Notification (Only if shared and partner exists): one message, saying
    // they were mentioned when they were
    if (partnerId && visibility === 'shared') {
      try {
        await notify({
          userId: partnerId,
          type: partnerMentioned ? 'mention' : 'post',
          title: partnerMentioned ? `${userName} mentioned you 📣` : 'New post from your partner 🤍',
          body: content
            ? content.slice(0, 60) + (content.length > 60 ? '...' : '')
            : `📷 ${imageUrls.length === 1 ? 'A photo' : `${imageUrls.length} photos`}`,
          url: '/protected/posts?tab=posts',
        })
      } catch (notifyError) {
        console.error("⚠️ Notification failed, but post was saved:", notifyError)
      }
    }

    return NextResponse.json({ post })

  } catch (err: any) {
    console.error("❌ API Route Crash:", err.message)
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
  }
}