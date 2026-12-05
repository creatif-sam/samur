'use client'

import { useEffect, useMemo, useState } from 'react'
import QRCode from 'react-qr-code'
import { toast } from 'sonner'
import { Check, Copy, Download, ExternalLink, EyeOff, Globe, Linkedin, Loader2, Mail, Phone, Share2 } from 'lucide-react'
import { useTranslation } from '@/contexts/TranslationContext'
import { createClient } from '@/lib/supabase/client'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'
import {
  EMPTY_CARD, cardProblems, cleanCard, displayLink, sameCard, toVCard, vcardFileName,
  type CardFields, type CardProblem,
} from '@/lib/card'

// The business card editor in Profile: a live preview with its QR code, the
// actions to share it, and the form. The card is saved in business_cards and
// shown to anyone at /card/<user id>.
export default function BusinessCardSection() {
  const { tr } = useTranslation()
  const [supabase] = useState(() => createClient())

  const [userId, setUserId] = useState<string | null>(null)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [fields, setFields] = useState<CardFields>(EMPTY_CARD)
  const [saved, setSaved] = useState<CardFields | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    let alive = true
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || !alive) { setLoading(false); return }
      const [{ data: profile }, { data: card }] = await Promise.all([
        supabase.from('profiles').select('name, avatar_url').eq('id', user.id).maybeSingle(),
        supabase.from('business_cards')
          .select('name, business_title, email, phone, linkedin, website')
          .eq('user_id', user.id).maybeSingle(),
      ])
      if (!alive) return
      setUserId(user.id)
      setAvatarUrl(profile?.avatar_url ?? null)
      if (card) {
        const c: CardFields = {
          name: card.name ?? '', business_title: card.business_title ?? '',
          email: card.email ?? '', phone: card.phone ?? '', linkedin: card.linkedin ?? '',
          website: card.website ?? '',
        }
        setFields(c)
        setSaved(c)
      } else {
        // No card yet: start from what the app already knows
        setFields({ ...EMPTY_CARD, name: profile?.name ?? '', email: user.email ?? '' })
      }
      setLoading(false)
    })()
    return () => { alive = false }
  }, [supabase])

  const clean = useMemo(() => cleanCard(fields), [fields])
  const problems = useMemo(() => cardProblems(fields), [fields])
  const dirty = !saved || !sameCard(clean, saved)
  const cardUrl = userId && typeof window !== 'undefined' ? `${window.location.origin}/card/${userId}` : ''
  const live = !!saved

  const set = (k: keyof CardFields) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setFields(f => ({ ...f, [k]: e.target.value }))

  const problemText: Record<CardProblem, string> = {
    name: tr('Add your name.'),
    email: tr('This email doesn’t look right.'),
    phone: tr('This number looks too short.'),
    website: tr('This website address doesn’t look right.'),
    contact: tr('Add at least one way to reach you: email, mobile, website or LinkedIn.'),
  }
  const show = (p: CardProblem) => touched && problems.includes(p)

  const save = async () => {
    setTouched(true)
    if (!userId || problems.length) return
    setSaving(true)
    const { error } = await supabase.from('business_cards').upsert(
      { user_id: userId, ...clean, avatar_url: avatarUrl, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' },
    )
    setSaving(false)
    if (error) {
      console.error('Business card save failed:', error.message)
      toast.error(tr('Couldn’t save your card. Check your connection and try again.'))
      return
    }
    setFields(clean)
    setSaved(clean)
    setTouched(false)
    toast.success(saved ? tr('Card updated') : tr('Your card is ready to share'))
  }

  const stopSharing = async () => {
    if (!userId || !confirm(tr('Stop sharing your card? Its link and QR code will no longer work. You can save it again later.'))) return
    const { error } = await supabase.from('business_cards').delete().eq('user_id', userId)
    if (error) { toast.error(tr('Couldn’t remove your card. Try again.')); return }
    setSaved(null)
    toast.success(tr('Your card is no longer shared'))
  }

  const copyLink = async () => {
    try { await navigator.clipboard.writeText(cardUrl); toast.success(tr('Link copied')) }
    catch { toast.error(tr('Couldn’t copy the link')) }
  }

  const share = async () => {
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ title: saved?.name || clean.name, text: tr('My business card'), url: cardUrl }) }
      catch { /* cancelled */ }
      return
    }
    copyLink()
  }

  const downloadContact = () => {
    const blob = new Blob([toVCard({ ...clean, url: cardUrl })], { type: 'text/vcard' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = vcardFileName(clean.name)
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  if (loading) {
    return <div className="h-64 rounded-3xl bg-muted animate-pulse" />
  }

  const shown = clean.name || clean.business_title ? clean : { ...clean, name: tr('Your name') }

  return (
    <div className="space-y-5">
      {/* Preview, as people will see it */}
      <div className="rounded-3xl bg-gradient-to-br from-violet-600 to-indigo-700 p-5 text-white shadow-lg">
        <div className="flex items-center gap-4">
          <Avatar className="w-16 h-16 border-2 border-white/70 shrink-0">
            <AvatarImage src={avatarUrl || undefined} />
            <AvatarFallback className="text-xl text-violet-700">{(clean.name || '?')[0]?.toUpperCase()}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="text-lg font-bold leading-tight break-words">{shown.name}</p>
            {clean.business_title && <p className="text-sm text-white/80 break-words">{clean.business_title}</p>}
          </div>
        </div>

        <div className="mt-4 space-y-1.5 text-sm">
          {clean.email && <p className="flex items-center gap-2 min-w-0"><Mail className="w-3.5 h-3.5 shrink-0 opacity-80" /><span className="truncate">{clean.email}</span></p>}
          {clean.phone && <p className="flex items-center gap-2"><Phone className="w-3.5 h-3.5 shrink-0 opacity-80" />{clean.phone}</p>}
          {clean.website && <p className="flex items-center gap-2 min-w-0"><Globe className="w-3.5 h-3.5 shrink-0 opacity-80" /><span className="truncate">{displayLink(clean.website)}</span></p>}
          {clean.linkedin && <p className="flex items-center gap-2 min-w-0"><Linkedin className="w-3.5 h-3.5 shrink-0 opacity-80" /><span className="truncate">{displayLink(clean.linkedin)}</span></p>}
        </div>

        {live && cardUrl && (
          <div className="mt-5 flex items-center gap-4">
            {/* QR codes need dark modules on a light background to scan */}
            <div className="rounded-2xl bg-white p-2.5 shrink-0">
              <QRCode value={cardUrl} size={104} bgColor="#FFFFFF" fgColor="#1E1B4B" />
            </div>
            <p className="text-xs text-white/85 leading-relaxed">
              {tr('Scan to get contact details')}
              {dirty && <span className="block mt-1 text-amber-200">{tr('Save to update what people see.')}</span>}
            </p>
          </div>
        )}
      </div>

      {/* Sharing */}
      {live ? (
        <div className="grid grid-cols-3 gap-2">
          <ActionButton icon={<Share2 className="w-4 h-4" />} label={tr('Share')} onClick={share} />
          <ActionButton icon={<Copy className="w-4 h-4" />} label={tr('Copy link')} onClick={copyLink} />
          <ActionButton icon={<Download className="w-4 h-4" />} label={tr('Contact file')} onClick={downloadContact} />
        </div>
      ) : (
        <p className="text-xs text-muted-foreground rounded-2xl bg-muted/60 px-4 py-3">
          {tr('Save your card to get its link and QR code.')}
        </p>
      )}

      {/* Form */}
      <div className="space-y-3">
        <Field label={tr('Name')} error={show('name') ? problemText.name : undefined}>
          <input value={fields.name} onChange={set('name')} autoComplete="name" className={inputClass(show('name'))} />
        </Field>
        <Field label={tr('Title')}>
          <input value={fields.business_title} onChange={set('business_title')} autoComplete="organization-title"
            placeholder={tr('e.g. Product designer')} className={inputClass(false)} />
        </Field>
        <Field label={tr('Email')} error={show('email') ? problemText.email : undefined}>
          <input value={fields.email} onChange={set('email')} type="email" inputMode="email" autoComplete="email"
            className={inputClass(show('email'))} />
        </Field>
        <Field label={tr('Mobile')} error={show('phone') ? problemText.phone : undefined}
          hint={tr('Start with + and your country code so people can call or WhatsApp you from abroad.')}>
          <input value={fields.phone} onChange={set('phone')} type="tel" inputMode="tel" autoComplete="tel"
            placeholder="+233 24 123 4567" className={inputClass(show('phone'))} />
        </Field>
        <Field label={tr('Website')} error={show('website') ? problemText.website : undefined}>
          <input value={fields.website} onChange={set('website')} type="url" inputMode="url" autoCapitalize="none" autoComplete="url"
            placeholder="yoursite.com" className={inputClass(show('website'))} />
        </Field>
        <Field label={tr('LinkedIn')}>
          <input value={fields.linkedin} onChange={set('linkedin')} inputMode="url" autoCapitalize="none"
            placeholder="linkedin.com/in/…" className={inputClass(false)} />
        </Field>
        {show('contact') && <p className="text-xs text-destructive">{problemText.contact}</p>}
      </div>

      <button
        onClick={save}
        disabled={saving || (live && !dirty)}
        className="w-full h-11 rounded-2xl bg-violet-600 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60 transition-opacity"
      >
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : live && !dirty ? <Check className="w-4 h-4" /> : null}
        {saving ? tr('Saving…') : live && !dirty ? tr('Saved') : live ? tr('Save changes') : tr('Create my card')}
      </button>

      {live && (
        <div className="flex items-center justify-between gap-3 text-xs">
          <a href={cardUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 font-semibold text-violet-600 dark:text-violet-400">
            <ExternalLink className="w-3.5 h-3.5" />{tr('Open my card')}
          </a>
          <button onClick={stopSharing} className="flex items-center gap-1.5 text-muted-foreground hover:text-destructive">
            <EyeOff className="w-3.5 h-3.5" />{tr('Stop sharing')}
          </button>
        </div>
      )}
    </div>
  )
}

const inputClass = (bad: boolean) => cn(
  'w-full h-11 rounded-xl border bg-background px-3.5 text-sm outline-none transition-colors',
  'focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20',
  bad ? 'border-destructive' : 'border-border',
)

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      {children}
      {error ? <span className="block text-xs text-destructive">{error}</span>
        : hint ? <span className="block text-[11px] text-muted-foreground">{hint}</span> : null}
    </label>
  )
}

function ActionButton({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick}
      className="flex flex-col items-center gap-1 rounded-2xl border border-border bg-muted/40 py-2.5 text-[11px] font-semibold hover:border-violet-400 transition-colors">
      {icon}{label}
    </button>
  )
}
