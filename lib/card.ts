// Business card: the fields people fill in, how they are cleaned before saving,
// and the contact file (vCard) a visitor can save to their phone.

export type CardFields = {
  name: string
  business_title: string
  email: string
  phone: string
  linkedin: string
  website: string
}

export type CardRow = CardFields & {
  user_id: string
  avatar_url: string | null
  updated_at?: string | null
}

export const EMPTY_CARD: CardFields = { name: '', business_title: '', email: '', phone: '', linkedin: '', website: '' }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const isCardId = (id: string) => UUID.test(id)

// "linkedin.com/in/sam" and "in/sam" both become a full https link; a bare
// handle like "sam-gyasi" becomes linkedin.com/in/sam-gyasi.
export function normalizeLinkedin(raw: string): string {
  const v = raw.trim()
  if (!v) return ''
  if (/^https?:\/\//i.test(v)) return v
  if (/^(www\.)?linkedin\.com\//i.test(v)) return `https://${v}`
  if (/^in\//i.test(v)) return `https://www.linkedin.com/${v}`
  if (/^[\w-]+$/.test(v)) return `https://www.linkedin.com/in/${v}`
  return `https://${v}`
}

// "mysite.com" becomes https://mysite.com; a link with its scheme stays as typed
export function normalizeWebsite(raw: string): string {
  const v = raw.trim()
  if (!v) return ''
  return /^https?:\/\//i.test(v) ? v : `https://${v}`
}

// A link shown without https:// and www., and without a lone trailing slash
export const displayLink = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')

// Keeps a leading + and the digits; spaces and dashes are only for display.
export function normalizePhone(raw: string): string {
  const v = raw.trim()
  if (!v) return ''
  const digits = v.replace(/[^\d]/g, '')
  return (v.startsWith('+') || v.startsWith('00') ? '+' : '') + digits.replace(/^00/, '')
}

export function cleanCard(f: CardFields): CardFields {
  return {
    name: f.name.trim().replace(/\s+/g, ' '),
    business_title: f.business_title.trim().replace(/\s+/g, ' '),
    email: f.email.trim().toLowerCase(),
    phone: normalizePhone(f.phone),
    linkedin: normalizeLinkedin(f.linkedin),
    website: normalizeWebsite(f.website),
  }
}

export type CardProblem = 'name' | 'email' | 'phone' | 'website' | 'contact'

// What stops a card from being saved, in the order the form shows the fields
export function cardProblems(f: CardFields): CardProblem[] {
  const c = cleanCard(f)
  const out: CardProblem[] = []
  if (!c.name) out.push('name')
  if (c.email && !EMAIL.test(c.email)) out.push('email')
  if (c.phone && c.phone.replace('+', '').length < 6) out.push('phone')
  if (c.website && !/^https?:\/\/[^\s/.]+\.[^\s]{2,}$/i.test(c.website)) out.push('website')
  if (!c.email && !c.phone && !c.linkedin && !c.website) out.push('contact')
  return out
}

export const sameCard = (a: CardFields, b: CardFields) =>
  (Object.keys(EMPTY_CARD) as (keyof CardFields)[]).every(k => a[k] === b[k])

// WhatsApp needs the number in international form, digits only
export const whatsappLink = (phone: string) =>
  phone.startsWith('+') ? `https://wa.me/${phone.slice(1)}` : null

const vEscape = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1')

// vCard 3.0 is what iPhone and Android contacts both import
export function toVCard(card: CardFields & { url?: string }): string {
  const c = cleanCard(card)
  const parts = c.name.split(' ')
  const family = parts.length > 1 ? parts[parts.length - 1] : ''
  const given = parts.length > 1 ? parts.slice(0, -1).join(' ') : c.name
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${vEscape(family)};${vEscape(given)};;;`,
    `FN:${vEscape(c.name)}`,
    c.business_title && `TITLE:${vEscape(c.business_title)}`,
    c.email && `EMAIL;TYPE=INTERNET:${vEscape(c.email)}`,
    c.phone && `TEL;TYPE=CELL:${vEscape(c.phone)}`,
    c.website && `URL:${vEscape(c.website)}`,
    c.linkedin && `URL:${vEscape(c.linkedin)}`,
    card.url && `NOTE:${vEscape(card.url)}`,
    'END:VCARD',
  ].filter(Boolean)
  return lines.join('\r\n') + '\r\n'
}

export const vcardFileName = (name: string) =>
  `${(name.trim() || 'contact').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'contact'}.vcf`
