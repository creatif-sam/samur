'use client'

/* eslint-disable @next/next/no-img-element -- small profile photos from Supabase storage */
import { useTranslation } from '@/contexts/TranslationContext'

export type FaceProfile = { id: string; name?: string; avatar_url?: string }

const firstName = (p: FaceProfile | null | undefined) => (p?.name || '').trim().split(/\s+/)[0] || ''

// One round photo with a white ring, or the first letter of the name when there is no photo.
export function Face({ profile, size, ring = 2, className = '', overlap = 0 }: { profile: FaceProfile | null | undefined; size: number; ring?: number; className?: string; overlap?: number }) {
  const style = { width: size, height: size, boxShadow: `0 0 0 ${ring}px #fff`, marginLeft: overlap ? -overlap : undefined }
  if (profile?.avatar_url) {
    return <img src={profile.avatar_url} alt="" aria-hidden className={`shrink-0 rounded-full object-cover bg-white/30 ${className}`} style={style} />
  }
  return (
    <span aria-hidden className={`shrink-0 rounded-full bg-violet-100 flex items-center justify-center font-black text-violet-700 ${className}`} style={{ ...style, fontSize: Math.round(size * 0.42) }}>
      {(firstName(profile) || '?')[0].toUpperCase()}
    </span>
  )
}

// Whose event it is or who sees it, for a card or a timeline block:
// your partner's event shows their face and name; your own shared event shows both faces.
export function SharedFaces({ kind, me, partner, size, labels = true }: {
  kind: 'theirs' | 'ours'
  me: FaceProfile | null | undefined
  partner: FaceProfile | null | undefined
  size: number
  labels?: boolean
}) {
  const { tr } = useTranslation()
  const name = firstName(partner) || tr('Partner')
  const ring = size < 24 ? 1.5 : 2
  if (kind === 'theirs') {
    return (
      <div className="flex min-w-0 items-center gap-2.5">
        <Face profile={partner} size={size} ring={ring} />
        {labels ? (
          <div className="min-w-0 flex flex-col leading-tight">
            <span className="truncate text-[13px] font-extrabold text-white">{name}</span>
            <span className="truncate text-[11px] font-semibold text-white/75">{tr('Shares it with you')}</span>
          </div>
        ) : (
          <span className="truncate text-[10px] font-extrabold text-white">{name}</span>
        )}
      </div>
    )
  }
  return (
    <div className="flex min-w-0 items-center gap-2" title={tr('Shared with {name}', { name })}>
      {labels ? <span className="truncate text-[11px] font-bold text-white/85">{tr('You & {name}', { name })}</span> : <span className="sr-only">{tr('Shared with {name}', { name })}</span>}
      <div className="flex shrink-0 items-center">
        <Face profile={me} size={size} ring={ring} />
        <Face profile={partner} size={size} ring={ring} className="relative" overlap={Math.round(size * 0.3)} />
      </div>
    </div>
  )
}
