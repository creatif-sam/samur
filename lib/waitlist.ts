// The app waitlist: when the Android and iPhone apps launch, checking what people
// type in, and the one welcome email each new person gets.

import { translate, type Language } from '@/lib/i18n'

// When the Android and iPhone apps launch (midnight UTC).
// Change this one line to move the launch.
export const LAUNCH_AT = '2027-01-19T00:00:00Z'

// "19 January 2027" / "19 janvier 2027", the same on the server and in the browser
export function launchDate(lang: Language) {
  return new Date(LAUNCH_AT).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', {
    timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric',
  })
}

export function cleanSignup(input: { name?: unknown; email?: unknown }) {
  const name = String(input.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 120)
  const email = String(input.email ?? '').trim().toLowerCase().slice(0, 254)
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null
  return { name, email }
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
const p = (html: string) => `<p style="margin:0 0 12px">${html}</p>`

export function welcomeEmail(lang: Language, name: string, siteUrl: string) {
  const t = (s: string, v?: Record<string, string>) => translate(lang, s, v)
  const host = siteUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')
  const subject = t("You're on the Mastery waitlist")
  const html = `<!doctype html><html><body style="margin:0;background:#F7F5FB;font-family:Arial,Helvetica,sans-serif;color:#1C1A2E">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border-radius:20px;overflow:hidden">
<tr><td style="background:#6D28D9;padding:24px 28px;color:#FFFFFF;font-size:20px;font-weight:bold">${esc(subject)}</td></tr>
<tr><td style="padding:24px 28px;font-size:15px;line-height:1.55">
${p(esc(t('Hi {name},', { name })))}
${p(esc(t('Thanks for joining the waitlist. The Mastery app for Android and iPhone launches on {date}, and we will email you that day.', { date: launchDate(lang) })))}
${p(`${esc(t("You don't have to wait: Mastery already works in your browser."))} <a href="${esc(siteUrl)}" style="color:#6D28D9;font-weight:bold">${esc(host)}</a>`)}
${p(`${esc(t('See you soon,'))}<br>${esc(t('The Mastery team'))}`)}
</td></tr></table>
<p style="font-size:12px;color:#6B6880;margin:16px 0 0;padding:0 16px">${esc(t("You're getting this because you joined the waitlist on {site}.", { site: host }))}</p>
</td></tr></table></body></html>`
  return { subject, html }
}
