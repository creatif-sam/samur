import { parseDateKey } from '@/lib/dates'
import { formatMoney } from '@/lib/money/format'
import { escapeHtml } from '@/lib/weekly-summary/email'
import { fmtMinutes, fmtPct, localeOf, translator, type Tr } from '@/lib/emailFormat'
import type { Advice, TimeMoneyData } from './stats'

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
const SERIF = "Georgia,'Times New Roman',serif"

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)

// Formatting and wording for one reader
function kit(d: TimeMoneyData) {
  const lang = d.language
  const locale = localeOf(lang)
  return {
    tr: translator(lang),
    h: (mins: number) => fmtMinutes(mins, lang),
    p: (n: number) => fmtPct(n, lang),
    money: (n: number) => formatMoney(n, d.symbol, locale),
    shortDate: (key: string) => parseDateKey(key).toLocaleDateString(locale, { month: 'short', day: 'numeric' }),
    weekday: (key: string) => parseDateKey(key).toLocaleDateString(locale, { weekday: 'narrow' }),
  }
}
type Kit = ReturnType<typeof kit>

// ── The one-line story ──────────────────────────────────────────────────────

export function headline(d: TimeMoneyData, k: Kit): { title: string; sub: string } {
  const { tr, h, money } = k
  const t = d.time
  const title = t.plannedCount === 0
    ? tr('No plan this week')
    : t.doneCount === 0
      ? tr('{planned} planned, nothing checked off', { planned: h(t.plannedMinutes) })
      : tr('{done} done of {planned} planned', { done: h(t.doneMinutes), planned: h(t.plannedMinutes) })
  const parts: string[] = [d.money.entries ? tr('{amount} spent', { amount: money(d.money.totals.spent) }) : tr('no money logged')]
  if (d.budget.week) {
    const left = d.budget.week.total - d.budget.week.spent
    parts.push(left >= 0 ? tr('within your weekly budget') : tr('{amount} over your weekly budget', { amount: money(-left) }))
  } else if (d.budget.month) {
    const left = d.budget.month.total - d.budget.month.spent
    parts.push(left >= 0 ? tr('{amount} left for the month', { amount: money(left) }) : tr('{amount} over the month’s budget', { amount: money(-left) }))
  }
  const lead = d.advice.some(a => a.tone === 'bad')
    ? tr('Let’s be practical.')
    : d.advice.some(a => a.tone === 'warn') ? tr('Good, with room to tighten.') : tr('A well-run week.')
  const rest = parts.join(', ')
  return { title, sub: `${lead} ${rest.charAt(0).toUpperCase()}${rest.slice(1)}.` }
}

// ── Pieces ──────────────────────────────────────────────────────────────────

function card(inner: string, title?: string) {
  return `<tr><td style="padding:6px 24px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="background-color:#ffffff;border-radius:20px;border:1px solid #ece8f7;">
      <tr><td style="padding:20px;">
        ${title ? `<div style="font-family:${FONT};font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#7c3aed;margin-bottom:14px;">${escapeHtml(title)}</div>` : ''}
        ${inner}
      </td></tr>
    </table>
  </td></tr>`
}

// lowerIsBetter: spending going down is good news
function delta(tr: Tr, cur: number, prev: number, format: (n: number) => string, lowerIsBetter = false) {
  const diff = cur - prev
  if (cur === 0 && prev === 0) return { text: tr('no change'), color: '#9ca3af' }
  if (Math.abs(diff) < 0.005) return { text: tr('same as last week'), color: '#9ca3af' }
  const good = lowerIsBetter ? diff < 0 : diff > 0
  return { text: tr('{arrow} {diff} vs last week', { arrow: diff > 0 ? '▲' : '▼', diff: format(Math.abs(diff)) }), color: good ? '#15803d' : '#b45309' }
}

function tile(o: { label: string; value: string; note?: string; delta?: { text: string; color: string }; accent: string; bg: string }) {
  return `<td width="50%" valign="top" style="padding:6px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${o.bg}" style="background-color:${o.bg};border-radius:16px;">
      <tr><td style="padding:16px 16px 14px;">
        <div style="font-family:${FONT};font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${o.accent};">${escapeHtml(o.label)}</div>
        <div style="font-family:${SERIF};font-size:28px;line-height:34px;font-weight:700;color:#1e1b4b;margin-top:4px;">${escapeHtml(o.value)}</div>
        ${o.note ? `<div style="font-family:${FONT};font-size:12px;color:#6b7280;margin-top:1px;">${escapeHtml(o.note)}</div>` : ''}
        ${o.delta ? `<div style="font-family:${FONT};font-size:12px;font-weight:600;color:${o.delta.color};margin-top:6px;">${escapeHtml(o.delta.text)}</div>` : ''}
      </td></tr>
    </table>
  </td>`
}

function tiles(...cells: string[]) {
  const rowsHtml: string[] = []
  for (let i = 0; i < cells.length; i += 2) rowsHtml.push(`<tr>${cells[i]}${cells[i + 1] ?? '<td width="50%"></td>'}</tr>`)
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rowsHtml.join('')}</table>`
}

// A two-part bar drawn with table cells (no images)
function bar(share: number, color: string, track = '#ede9fe') {
  const p = Math.min(100, Math.max(0, Math.round(share * 100)))
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;"><tr>
    ${p > 0 ? `<td width="${p}%" height="8" bgcolor="${color}" style="height:8px;background-color:${color};border-radius:4px;font-size:0;line-height:0;">&nbsp;</td>` : ''}
    ${p < 100 ? `<td width="${100 - p}%" height="8" bgcolor="${track}" style="height:8px;background-color:${track};border-radius:4px;font-size:0;line-height:0;">&nbsp;</td>` : ''}
  </tr></table>`
}

// One labelled row with a figure on the right and a bar under it
function barRow(label: string, figure: string, share: number, color: string, opts: { track?: string; figureColor?: string } = {}) {
  return `<tr><td style="padding:9px 0 2px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="font-family:${FONT};font-size:14px;color:#1f2937;">${label}</td>
      <td align="right" style="font-family:${FONT};font-size:12px;font-weight:600;color:${opts.figureColor ?? '#6b7280'};white-space:nowrap;padding-left:10px;">${escapeHtml(figure)}</td>
    </tr></table>
    ${bar(share, color, opts.track)}
  </td></tr>`
}

const subhead = (text: string) =>
  `<div style="font-family:${FONT};font-size:13px;font-weight:700;color:#4c1d95;margin-top:18px;">${escapeHtml(text)}</div>`

const TONE = {
  good: { dot: '#22c55e', bg: '#f0fdf4' },
  warn: { dot: '#f59e0b', bg: '#fffbeb' },
  bad: { dot: '#ef4444', bg: '#fef2f2' },
} as const

function adviceRows(advice: Advice[], tr: Tr) {
  return advice.map(a => `<tr><td style="padding:4px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${TONE[a.tone].bg}" style="background-color:${TONE[a.tone].bg};border-radius:12px;"><tr>
      <td width="22" valign="top" style="padding:13px 0 0 14px;font-family:${FONT};font-size:14px;line-height:14px;color:${TONE[a.tone].dot};">●</td>
      <td style="padding:11px 14px 11px 8px;font-family:${FONT};font-size:14px;line-height:21px;color:#1f2937;">
        ${escapeHtml(a.text)}
        ${a.action ? `<div style="margin-top:4px;font-weight:700;color:#4c1d95;">${escapeHtml(tr('Do this:'))} <span style="font-weight:600;color:#1f2937;">${escapeHtml(a.action)}</span></div>` : ''}
      </td>
    </tr></table>
  </td></tr>`).join('')
}

// Each day: ✓ something checked off, ! planned but nothing checked off, · nothing planned
function dayStrip(d: TimeMoneyData, k: Kit) {
  const empty = new Set(d.time.emptyDays)
  const unticked = new Set(d.time.untickedDays)
  const cells = d.days.map(day => {
    const [sym, bg, fg] = empty.has(day) ? ['·', '#f3f4f6', '#9ca3af'] : unticked.has(day) ? ['!', '#fee2e2', '#b91c1c'] : ['✓', '#6d28d9', '#ffffff']
    return `<td align="center" style="padding:0 3px;">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td width="34" height="34" align="center" valign="middle" bgcolor="${bg}" style="background-color:${bg};border-radius:17px;font-family:${FONT};font-size:14px;font-weight:700;color:${fg};">${sym}</td>
      </tr></table>
      <div style="font-family:${FONT};font-size:11px;font-weight:600;color:#9ca3af;margin-top:5px;">${escapeHtml(k.weekday(day))}</div>
    </td>`
  }).join('')
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${cells}</tr></table>
  <div style="font-family:${FONT};font-size:11px;color:#9ca3af;margin-top:10px;text-align:center;">✓ ${escapeHtml(k.tr('checked something off'))} &nbsp;·&nbsp; <span style="color:#b91c1c;">!</span> ${escapeHtml(k.tr('planned, nothing checked'))} &nbsp;·&nbsp; · ${escapeHtml(k.tr('no plan'))}</div>`
}

function roleRows(d: TimeMoneyData, k: Kit) {
  const roles = d.time.byRole.filter(r => r.planned > 0).slice(0, 6)
  if (!roles.length) return ''
  return `${subhead(k.tr('Where your planned time went'))}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${roles.map(r =>
    barRow(`<span style="color:${r.color};">●</span> ${escapeHtml(r.name)}`, k.tr('{done} of {planned} done', { done: k.h(r.done), planned: k.h(r.planned) }), r.planned > 0 ? r.done / r.planned : 0, r.color),
  ).join('')}</table>`
}

function moneyBody(d: TimeMoneyData, k: Kit) {
  const { tr, money } = k
  const m = d.money
  const t = m.totals
  if (m.entries === 0) {
    return `<div style="font-family:${FONT};font-size:14px;color:#6b7280;">${escapeHtml(tr('Nothing was logged this week.'))}</div>`
  }
  const extra: string[] = []
  if (t.income > 0) extra.push(tr('Income {amount}', { amount: money(t.income) }))
  if (t.saved > 0) extra.push(tr('Saved {amount}', { amount: money(t.saved) }))
  if (t.debts > 0) extra.push(tr('To debts {amount}', { amount: money(t.debts) }))

  const cats = m.top.length
    ? `${subhead(tr('Where it went'))}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${m.top.map(c =>
        barRow(escapeHtml(c.name), `${money(c.amount)} · ${k.p(Math.round(c.share * 100))}`, c.share, '#0f766e', { track: '#ccfbf1' }),
      ).join('')}</table>`
    : ''

  const budgets: string[] = []
  if (d.budget.week) {
    const b = d.budget.week
    const over = b.spent > b.total
    budgets.push(barRow(escapeHtml(tr('Weekly budget')), tr('{spent} of {total}', { spent: money(b.spent), total: money(b.total) }), b.spent / b.total, over ? '#ef4444' : '#6d28d9', { figureColor: over ? '#b91c1c' : undefined }))
  }
  if (d.budget.month) {
    const b = d.budget.month
    const over = b.spent > b.total
    const label = `${escapeHtml(tr('This month so far'))} <span style="color:#9ca3af;font-size:12px;">${escapeHtml(tr('(day {n} of {total})', { n: b.daysPassed, total: b.daysInMonth }))}</span>`
    budgets.push(barRow(label, tr('{spent} of {total}', { spent: money(b.spent), total: money(b.total) }), b.spent / b.total, over ? '#ef4444' : '#6d28d9', { figureColor: over ? '#b91c1c' : undefined }))
  }

  const biggest = m.biggest
    ? `<div style="font-family:${FONT};font-size:13px;color:#6b7280;margin-top:14px;">${escapeHtml(tr('Biggest expense:'))} <strong style="color:#1f2937;">${escapeHtml(m.biggest.title)}</strong>, ${escapeHtml(money(m.biggest.amount))}${m.biggest.name ? ` (${escapeHtml(m.biggest.name)})` : ''}</div>`
    : ''

  return `
    <div style="font-family:${FONT};font-size:13px;color:#6b7280;">${extra.map(escapeHtml).join(' &nbsp;·&nbsp; ') || '&nbsp;'}</div>
    ${cats}
    ${biggest}
    ${budgets.length ? `${subhead(tr('Budget'))}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${budgets.join('')}</table>` : ''}`
}

function button(href: string, label: string, primary: boolean) {
  const bg = primary ? '#6d28d9' : '#ede9fe'
  return `<td align="center" bgcolor="${bg}" style="background-color:${bg};border-radius:14px;">
    <a href="${href}" style="display:inline-block;padding:14px 22px;font-family:${FONT};font-size:14px;font-weight:700;color:${primary ? '#ffffff' : '#4c1d95'};text-decoration:none;">${escapeHtml(label)}</a>
  </td>`
}

// ── The email ───────────────────────────────────────────────────────────────

export function buildTimeMoneyEmail(d: TimeMoneyData, appUrl: string): { subject: string; html: string; text: string } {
  const k = kit(d)
  const { tr, h, money } = k
  const t = d.time
  const tb = d.timeBefore
  const m = d.money
  const story = headline(d, k)
  const range = `${k.shortDate(d.weekStart)} – ${k.shortDate(d.weekEnd)}`
  const settingsUrl = `${appUrl}/protected/profile`
  const plannerUrl = `${appUrl}/protected/planner`
  const moneyUrl = `${appUrl}/protected/planner/day?mode=money`
  const donePct = k.p(pct(t.doneCount, t.plannedCount))
  const preheader = `${story.title}. ${story.sub}`

  const timeBody = `
    ${tiles(
      tile({ label: `🗓 ${tr('Planned')}`, value: h(t.plannedMinutes), note: tr('{n} {n:event|events}', { n: t.plannedCount }), delta: delta(tr, t.plannedMinutes, tb.plannedMinutes, h), accent: '#7c3aed', bg: '#f5f3ff' }),
      tile({ label: `✅ ${tr('Done')}`, value: h(t.doneMinutes), note: t.plannedCount ? tr('{n} checked off · {pct}', { n: t.doneCount, pct: donePct }) : tr('nothing planned'), delta: delta(tr, t.doneMinutes, tb.doneMinutes, h), accent: '#15803d', bg: '#f0fdf4' }),
      tile({ label: `🛠 ${tr('Work sessions')}`, value: h(t.workMinutes), note: tr('{n} logged in Create', { n: t.workSessions }), delta: delta(tr, t.workMinutes, tb.workMinutes, h), accent: '#0369a1', bg: '#f0f9ff' }),
      tile({ label: `🙏 ${tr('Prayer')}`, value: h(t.prayerMinutes), delta: delta(tr, t.prayerMinutes, tb.prayerMinutes, h), accent: '#b45309', bg: '#fffbeb' }),
    )}
    <div style="height:14px;line-height:14px;font-size:0;">&nbsp;</div>
    ${dayStrip(d, k)}
    ${roleRows(d, k)}`

  const moneyTiles = m.entries
    ? tiles(
        tile({ label: `💸 ${tr('Spent')}`, value: money(m.totals.spent), note: tr('{n} of {total} days logged', { n: m.daysLogged, total: d.days.length }), delta: delta(tr, m.totals.spent, d.moneyBefore.totals.spent, money, true), accent: '#0f766e', bg: '#f0fdfa' }),
        tile({ label: `🧾 ${tr('Entries')}`, value: String(m.entries), note: tr('{n:entry logged|entries logged}', { n: m.entries }), accent: '#7c3aed', bg: '#f5f3ff' }),
      )
    : ''

  const html = `<!DOCTYPE html>
<html lang="${d.language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${escapeHtml(tr('Your time and money, {range}', { range }))}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f1fb;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#f4f1fb;font-size:1px;line-height:1px;">${escapeHtml(preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f4f1fb" style="background-color:#f4f1fb;">
<tr><td align="center" style="padding:24px 8px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;">

  <!-- Header -->
  <tr><td bgcolor="#134e4a" style="background-color:#134e4a;background-image:linear-gradient(135deg,#2e1065 0%,#0f766e 100%);border-radius:24px 24px 0 0;padding:28px 28px 26px;">
    <div style="font-family:${FONT};font-size:12px;font-weight:700;letter-spacing:3px;color:#fcd34d;">${escapeHtml(tr('MASTERY · TIME & MONEY'))}</div>
    <div style="font-family:${FONT};font-size:13px;color:#c4b5fd;margin-top:6px;">${escapeHtml(range)}</div>
    <div style="font-family:${FONT};font-size:15px;color:#ede9fe;margin-top:22px;">${escapeHtml(tr('Hi {name},', { name: d.displayName }))}</div>
    <div style="font-family:${SERIF};font-size:28px;line-height:34px;font-weight:700;color:#ffffff;margin-top:6px;">${escapeHtml(story.title)}</div>
    <div style="font-family:${FONT};font-size:14px;line-height:21px;color:#ddd6fe;margin-top:8px;">${escapeHtml(story.sub)}</div>
  </td></tr>
  <tr><td height="14" style="font-size:0;line-height:0;">&nbsp;</td></tr>

  ${d.advice.length ? card(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${adviceRows(d.advice, tr)}</table>`, tr('Straight talk')) : ''}

  ${card(timeBody, tr('Your time'))}

  ${card(`${moneyTiles}${moneyBody(d, k)}`, tr('Your money'))}

  <!-- CTA -->
  <tr><td align="center" style="padding:22px 24px 8px;">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      ${button(plannerUrl, `${tr('Plan next week')} →`, true)}
      <td width="10">&nbsp;</td>
      ${button(moneyUrl, tr('Open Money'), false)}
    </tr></table>
  </td></tr>

  <!-- Footer -->
  <tr><td align="center" style="padding:20px 24px 8px;font-family:${FONT};font-size:12px;line-height:19px;color:#9ca3af;">
    ${escapeHtml(tr('Sent every Sunday because the time & money email is on for your account.'))}<br>
    <a href="${settingsUrl}" style="color:#7c3aed;text-decoration:underline;">${escapeHtml(tr('Switch it off in Profile → Notifications'))}</a>
  </td></tr>

</table>
</td></tr>
</table>
</body>
</html>`

  const lines = [
    tr('Mastery · your time and money, {range}', { range }),
    '',
    tr('Hi {name},', { name: d.displayName }),
    `${story.title}. ${story.sub}`,
    '',
    ...(d.advice.length
      ? [tr('Straight talk').toUpperCase(), ...d.advice.flatMap(a => [`- ${a.text}`, ...(a.action ? [`  ${tr('Do this:')} ${a.action}`] : [])]), '']
      : []),
    tr('Your time').toUpperCase(),
    tr('Planned: {time} ({n} {n:event|events})', { time: h(t.plannedMinutes), n: t.plannedCount }),
    t.plannedCount
      ? tr('Done: {time} ({n} checked off, {pct})', { time: h(t.doneMinutes), n: t.doneCount, pct: donePct })
      : tr('Done: {time} ({n} checked off)', { time: h(t.doneMinutes), n: t.doneCount }),
    tr('Work sessions: {time} ({n})', { time: h(t.workMinutes), n: t.workSessions }),
    tr('Prayer: {time}', { time: h(t.prayerMinutes) }),
    ...t.byRole.filter(r => r.planned > 0).slice(0, 6).map(r => `  ${r.name}: ${tr('{done} of {planned} done', { done: h(r.done), planned: h(r.planned) })}`),
    '',
    tr('Your money').toUpperCase(),
    ...(m.entries
      ? [
          tr('Spent: {amount} (last week {before}), {n} of {total} days logged', { amount: money(m.totals.spent), before: money(d.moneyBefore.totals.spent), n: m.daysLogged, total: d.days.length }),
          ...(m.totals.income > 0 ? [tr('Income: {amount}', { amount: money(m.totals.income) })] : []),
          ...(m.totals.saved > 0 ? [tr('Saved: {amount}', { amount: money(m.totals.saved) })] : []),
          ...m.top.map(c => `  ${c.name}: ${money(c.amount)} (${k.p(Math.round(c.share * 100))})`),
          ...(m.biggest ? [tr('Biggest expense: {title}, {amount}', { title: m.biggest.title, amount: money(m.biggest.amount) })] : []),
        ]
      : [tr('Nothing was logged this week.')]),
    ...(d.budget.week ? [tr('Weekly budget: {spent} of {total}', { spent: money(d.budget.week.spent), total: money(d.budget.week.total) })] : []),
    ...(d.budget.month ? [tr('This month so far: {spent} of {total}', { spent: money(d.budget.month.spent), total: money(d.budget.month.total) })] : []),
    '',
    tr('Plan next week: {url}', { url: plannerUrl }),
    tr('Switch this email off: {url}', { url: settingsUrl }),
  ]

  return { subject: tr('Time & money: {title} · {range}', { title: story.title, range }), html, text: lines.join('\n') }
}
