import { Download, Globe, Linkedin, Mail, MessageCircle, Phone } from 'lucide-react'
import { displayLink, whatsappLink, type CardRow } from '@/lib/card'

// The business card as a visitor sees it at /card/<user id>. No hooks, so the
// server page renders it directly.
export function PublicCard({ card, t }: { card: CardRow; t: (text: string) => string }) {
  const whatsapp = card.phone ? whatsappLink(card.phone) : null
  const initial = (card.name || '?')[0]?.toUpperCase()

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#F7F5FB] dark:bg-background p-5">
      <div className="w-full max-w-sm overflow-hidden rounded-[2rem] bg-background shadow-xl">
        <div className="bg-gradient-to-br from-violet-600 to-indigo-700 px-6 pt-8 pb-14 text-center text-white">
          {card.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={card.avatar_url} alt="" className="mx-auto h-24 w-24 rounded-full border-4 border-white/80 object-cover" />
          ) : (
            <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full border-4 border-white/80 bg-white/15 text-3xl font-bold">{initial}</div>
          )}
          <h1 className="mt-4 text-2xl font-bold leading-tight break-words">{card.name}</h1>
          {card.business_title && <p className="mt-1 text-sm text-white/85 break-words">{card.business_title}</p>}
        </div>

        <div className="-mt-8 space-y-2.5 px-5 pb-6">
          <a href={`/card/${card.user_id}/vcard`}
            className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-amber-400 text-sm font-bold text-[#1E1B4B] shadow-md">
            <Download className="h-4 w-4" />{t('Save contact')}
          </a>
          {card.phone && <Row href={`tel:${card.phone}`} icon={<Phone className="h-4 w-4" />} label={t('Call')} value={card.phone} />}
          {whatsapp && <Row href={whatsapp} icon={<MessageCircle className="h-4 w-4" />} label="WhatsApp" value={card.phone} external />}
          {card.email && <Row href={`mailto:${card.email}`} icon={<Mail className="h-4 w-4" />} label={t('Email')} value={card.email} />}
          {card.website && <Row href={card.website} icon={<Globe className="h-4 w-4" />} label={t('Website')} value={displayLink(card.website)} external />}
          {card.linkedin && <Row href={card.linkedin} icon={<Linkedin className="h-4 w-4" />} label="LinkedIn" value={displayLink(card.linkedin)} external />}
        </div>

        <p className="pb-5 text-center text-[11px] text-muted-foreground">{t('Shared with Mastery')}</p>
      </div>
    </main>
  )
}

function Row({ href, icon, label, value, external }: { href: string; icon: React.ReactNode; label: string; value: string; external?: boolean }) {
  return (
    <a href={href} {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}
      className="flex items-center gap-3 rounded-2xl border border-border bg-background px-4 py-3 transition-colors hover:border-violet-400">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/40 dark:text-violet-300">{icon}</span>
      <span className="min-w-0">
        <span className="block text-[11px] font-semibold text-muted-foreground">{label}</span>
        <span className="block truncate text-sm font-semibold">{value}</span>
      </span>
    </a>
  )
}
