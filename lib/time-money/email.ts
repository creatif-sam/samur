import { parseDateKey } from '@/lib/dates'
import { formatMoney } from '@/lib/money/format'
import { escapeHtml } from '@/lib/weekly-summary/email'
import type { Advice, TimeMoneyData } from './stats'

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
const SERIF = "Georgia,'Times New Roman',serif"

const fmtMinutes = (mins: number) => {
  const m = Math.round(mins)
  if (m < 60) return `${m}m`
  return m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m / 60}h`
}
const shortDate = (key: string) => parseDateKey(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const weekday = (key: string) => parseDateKey(key).toLocaleDateString('en-US', { weekday: 'narrow' })
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)

// ── The one-line story ──────────────────────────────────────────────────────

export function headline(d: TimeMoneyData, money: (n: number) => string): { title: string; sub: string } {
  const t = d.time
  const title = t.plannedCount === 0
    ? 'No plan this week'
    : t.doneCount === 0
      ? `${fmtMinutes(t.plannedMinutes)} planned, nothing checked off`
      : `${fmtMinutes(t.doneMinutes)} done of ${fmtMinutes(t.plannedMinutes)} planned`
  const parts: string[] = [d.money.entries ? `${money(d.money.totals.spent)} spent` : 'no money logged']
  if (d.budget.week) {
    const left = d.budget.week.total - d.budget.week.spent
    parts.push(left >= 0 ? 'within your weekly budget' : `${money(-left)} over your weekly budget`)
  } else if (d.budget.month) {
    const left = d.budget.month.total - d.budget.month.spent
    parts.push(left >= 0 ? `${money(left)} left for the month` : `${money(-left)} over the month’s budget`)
  }
  const bad = d.advice.filter(a => a.tone === 'bad').length
  const lead = bad ? 'Let’s be practical. ' : d.advice.some(a => a.tone === 'warn') ? 'Good, with room to tighten. ' : 'A well-run week. '
  const rest = parts.join(', ')
  return { title, sub: `${lead}${rest.charAt(0).toUpperCase()}${rest.slice(1)}.` }
}

// ── Pieces ──────────────────────────────────────────────────────────────────

function card(inner: string, title?: string) {
  return `<tr><td style="padding:6px 24px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="background-color:#ffffff;border-radius:20px;border:1px solid #ece8f7;">
      <tr><td style="padding:20px;">
        ${title ? `<div style="font-family:${FONT};font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#7c3aed;margin-bottom:14px;">${title}</div>` : ''}
        ${inner}
      </td></tr>
    </table>
  </td></tr>`
}

// lowerIsBetter: spending going down is good news
function delta(cur: number, prev: number, format: (n: number) => string, lowerIsBetter = false) {
  const diff = cur - prev
  if (cur === 0 && prev === 0) return { text: 'no change', color: '#9ca3af' }
  if (Math.abs(diff) < 0.005) return { text: 'same as last week', color: '#9ca3af' }
  const good = lowerIsBetter ? diff < 0 : diff > 0
  return { text: `${diff > 0 ? '▲' : '▼'} ${format(Math.abs(diff))} vs last week`, color: good ? '#15803d' : '#b45309' }
}

function tile(o: { label: string; value: string; note?: string; delta?: { text: string; color: string }; accent: string; bg: string }) {
  return `<td width="50%" valign="top" style="padding:6px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${o.bg}" style="background-color:${o.bg};border-radius:16px;">
      <tr><td style="padding:16px 16px 14px;">
        <div style="font-family:${FONT};font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${o.accent};">${o.label}</div>
        <div style="font-family:${SERIF};font-size:28px;line-height:34px;font-weight:700;color:#1e1b4b;margin-top:4px;">${o.value}</div>
        ${o.note ? `<div style="font-family:${FONT};font-size:12px;color:#6b7280;margin-top:1px;">${o.note}</div>` : ''}
        ${o.delta ? `<div style="font-family:${FONT};font-size:12px;font-weight:600;color:${o.delta.color};margin-top:6px;">${o.delta.text}</div>` : ''}
      </td></tr>
    </table>
  </td>`
}

function tiles(...cells: string[]) {
  const rowsHtml: string[] = []
  for (let i = 0; i < cells.length; i += 2) rowsHtml.push(`<tr>${cells[i]}${cells[i + 1] ?? '<td width="50%"></td>'}</tr>`)
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" >${rowsHtml.join('')}</table>`
}

// A two-part bar: `done` of `total`, drawn with table cells (no images)
function bar(share: number, color: string, track = '#ede9fe') {
  const p = Math.min(100, Math.max(0, Math.round(share * 100)))
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;"><tr>
    ${p > 0 ? `<td width="${p}%" height="8" bgcolor="${color}" style="height:8px;background-color:${color};border-radius:4px;font-size:0;line-height:0;">&nbsp;</td>` : ''}
    ${p < 100 ? `<td width="${100 - p}%" height="8" bgcolor="${track}" style="height:8px;background-color:${track};border-radius:4px;font-size:0;line-height:0;">&nbsp;</td>` : ''}
  </tr></table>`
}

const TONE = {
  good: { dot: '#22c55e', bg: '#f0fdf4' },
  warn: { dot: '#f59e0b', bg: '#fffbeb' },
  bad: { dot: '#ef4444', bg: '#fef2f2' },
} as const

function adviceRows(advice: Advice[]) {
  return advice.map(a => `<tr><td style="padding:4px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${TONE[a.tone].bg}" style="background-color:${TONE[a.tone].bg};border-radius:12px;"><tr>
      <td width="22" valign="top" style="padding:13px 0 0 14px;font-family:${FONT};font-size:14px;line-height:14px;color:${TONE[a.tone].dot};">●</td>
      <td style="padding:11px 14px 11px 8px;font-family:${FONT};font-size:14px;line-height:21px;color:#1f2937;">
        ${escapeHtml(a.text)}
        ${a.action ? `<div style="margin-top:4px;font-weight:700;color:#4c1d95;">Do this: <span style="font-weight:600;color:#1f2937;">${escapeHtml(a.action)}</span></div>` : ''}
      </td>
    </tr></table>
  </td></tr>`).join('')
}

// Each day: ✓ something checked off, ! planned but nothing checked off, · nothing planned
function dayStrip(d: TimeMoneyData) {
  const empty = new Set(d.time.emptyDays)
  const unticked = new Set(d.time.untickedDays)
  const cells = d.days.map(day => {
    const [sym, bg, fg] = empty.has(day) ? ['·', '#f3f4f6', '#9ca3af'] : unticked.has(day) ? ['!', '#fee2e2', '#b91c1c'] : ['✓', '#6d28d9', '#ffffff']
    return `<td align="center" style="padding:0 3px;">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td width="34" height="34" align="center" valign="middle" bgcolor="${bg}" style="background-color:${bg};border-radius:17px;font-family:${FONT};font-size:14px;font-weight:700;color:${fg};">${sym}</td>
      </tr></table>
      <div style="font-family:${FONT};font-size:11px;font-weight:600;color:#9ca3af;margin-top:5px;">${weekday(day)}</div>
    </td>`
  }).join('')
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${cells}</tr></table>
  <div style="font-family:${FONT};font-size:11px;color:#9ca3af;margin-top:10px;text-align:center;">✓ checked something off &nbsp;·&nbsp; <span style="color:#b91c1c;">!</span> planned, nothing checked &nbsp;·&nbsp; · no plan</div>`
}

function roleRows(d: TimeMoneyData) {
  const roles = d.time.byRole.filter(r => r.planned > 0).slice(0, 6)
  if (!roles.length) return ''
  return `<div style="font-family:${FONT};font-size:13px;font-weight:700;color:#4c1d95;margin-top:18px;">Where your planned time went</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${roles.map(r => `<tr><td style="padding:9px 0 2px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="font-family:${FONT};font-size:14px;color:#1f2937;"><span style="color:${r.color};">●</span> ${escapeHtml(r.name)}</td>
      <td align="right" style="font-family:${FONT};font-size:12px;font-weight:600;color:#6b7280;white-space:nowrap;">${fmtMinutes(r.done)} of ${fmtMinutes(r.planned)} done</td>
    </tr></table>
    ${bar(r.planned > 0 ? r.done / r.planned : 0, r.color)}
  </td></tr>`).join('')}</table>`
}

function moneyBody(d: TimeMoneyData, money: (n: number) => string) {
  const m = d.money
  const t = m.totals
  if (m.entries === 0) {
    return `<div style="font-family:${FONT};font-size:14px;color:#6b7280;">Nothing was logged this week.</div>`
  }
  const extra: string[] = []
  if (t.income > 0) extra.push(`Income ${money(t.income)}`)
  if (t.saved > 0) extra.push(`Saved ${money(t.saved)}`)
  if (t.debts > 0) extra.push(`To debts ${money(t.debts)}`)

  const cats = m.top.length ? `<div style="font-family:${FONT};font-size:13px;font-weight:700;color:#4c1d95;margin-top:18px;">Where it went</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${m.top.map(c => `<tr><td style="padding:9px 0 2px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td style="font-family:${FONT};font-size:14px;color:#1f2937;">${escapeHtml(c.name)}</td>
        <td align="right" style="font-family:${FONT};font-size:12px;font-weight:600;color:#6b7280;white-space:nowrap;">${money(c.amount)} · ${Math.round(c.share * 100)}%</td>
      </tr></table>
      ${bar(c.share, '#0f766e', '#ccfbf1')}
    </td></tr>`).join('')}</table>` : ''

  const budgets: string[] = []
  if (d.budget.week) {
    const b = d.budget.week
    const over = b.spent > b.total
    budgets.push(`<tr><td style="padding:9px 0 2px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td style="font-family:${FONT};font-size:14px;color:#1f2937;">Weekly budget</td>
        <td align="right" style="font-family:${FONT};font-size:12px;font-weight:600;color:${over ? '#b91c1c' : '#6b7280'};white-space:nowrap;">${money(b.spent)} of ${money(b.total)}</td>
      </tr></table>${bar(b.spent / b.total, over ? '#ef4444' : '#6d28d9')}</td></tr>`)
  }
  if (d.budget.month) {
    const b = d.budget.month
    const over = b.spent > b.total
    budgets.push(`<tr><td style="padding:9px 0 2px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td style="font-family:${FONT};font-size:14px;color:#1f2937;">This month so far <span style="color:#9ca3af;font-size:12px;">(day ${b.daysPassed} of ${b.daysInMonth})</span></td>
        <td align="right" style="font-family:${FONT};font-size:12px;font-weight:600;color:${over ? '#b91c1c' : '#6b7280'};white-space:nowrap;">${money(b.spent)} of ${money(b.total)}</td>
      </tr></table>${bar(b.spent / b.total, over ? '#ef4444' : '#6d28d9')}</td></tr>`)
  }

  return `
    <div style="font-family:${FONT};font-size:13px;color:#6b7280;">${extra.join(' &nbsp;·&nbsp; ') || '&nbsp;'}</div>
    ${cats}
    ${m.biggest ? `<div style="font-family:${FONT};font-size:13px;color:#6b7280;margin-top:14px;">Biggest expense: <strong style="color:#1f2937;">${escapeHtml(m.biggest.title)}</strong>, ${money(m.biggest.amount)}${m.biggest.name ? ` (${escapeHtml(m.biggest.name)})` : ''}</div>` : ''}
    ${budgets.length ? `<div style="font-family:${FONT};font-size:13px;font-weight:700;color:#4c1d95;margin-top:18px;">Budget</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${budgets.join('')}</table>` : ''}`
}

function button(href: string, label: string, primary: boolean) {
  const bg = primary ? '#6d28d9' : '#ede9fe'
  return `<td align="center" bgcolor="${bg}" style="background-color:${bg};border-radius:14px;">
    <a href="${href}" style="display:inline-block;padding:14px 22px;font-family:${FONT};font-size:14px;font-weight:700;color:${primary ? '#ffffff' : '#4c1d95'};text-decoration:none;">${label}</a>
  </td>`
}

// ── The email ───────────────────────────────────────────────────────────────

export function buildTimeMoneyEmail(d: TimeMoneyData, appUrl: string): { subject: string; html: string; text: string } {
  const money = (n: number) => formatMoney(n, d.symbol, 'en-GB')
  const t = d.time
  const tb = d.timeBefore
  const m = d.money
  const story = headline(d, money)
  const range = `${shortDate(d.weekStart)} – ${shortDate(d.weekEnd)}`
  const name = escapeHtml(d.displayName)
  const settingsUrl = `${appUrl}/protected/profile`
  const plannerUrl = `${appUrl}/protected/planner`
  const moneyUrl = `${appUrl}/protected/planner/day?mode=money`
  const donePct = pct(t.doneCount, t.plannedCount)
  const preheader = `${story.title}. ${story.sub}`

  const timeBody = `
    ${tiles(
      tile({ label: '🗓 Planned', value: fmtMinutes(t.plannedMinutes), note: `${t.plannedCount} ${t.plannedCount === 1 ? 'event' : 'events'}`, delta: delta(t.plannedMinutes, tb.plannedMinutes, fmtMinutes), accent: '#7c3aed', bg: '#f5f3ff' }),
      tile({ label: '✅ Done', value: fmtMinutes(t.doneMinutes), note: t.plannedCount ? `${t.doneCount} checked off · ${donePct}%` : 'nothing planned', delta: delta(t.doneMinutes, tb.doneMinutes, fmtMinutes), accent: '#15803d', bg: '#f0fdf4' }),
      tile({ label: '🛠 Work sessions', value: fmtMinutes(t.workMinutes), note: `${t.workSessions} logged in Create`, delta: delta(t.workMinutes, tb.workMinutes, fmtMinutes), accent: '#0369a1', bg: '#f0f9ff' }),
      tile({ label: '🙏 Prayer', value: fmtMinutes(t.prayerMinutes), delta: delta(t.prayerMinutes, tb.prayerMinutes, fmtMinutes), accent: '#b45309', bg: '#fffbeb' }),
    )}
    <div style="height:14px;line-height:14px;font-size:0;">&nbsp;</div>
    ${dayStrip(d)}
    ${roleRows(d)}`

  const moneyTiles = m.entries
    ? tiles(
        tile({ label: '💸 Spent', value: money(m.totals.spent), note: `${m.daysLogged} of ${d.days.length} days logged`, delta: delta(m.totals.spent, d.moneyBefore.totals.spent, money, true), accent: '#0f766e', bg: '#f0fdfa' }),
        tile({ label: '🧾 Entries', value: String(m.entries), note: m.entries === 1 ? 'entry logged' : 'entries logged', accent: '#7c3aed', bg: '#f5f3ff' }),
      )
    : ''

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Your time and money, ${range}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f1fb;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#f4f1fb;font-size:1px;line-height:1px;">${escapeHtml(preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f4f1fb" style="background-color:#f4f1fb;">
<tr><td align="center" style="padding:24px 8px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;">

  <!-- Header -->
  <tr><td bgcolor="#134e4a" style="background-color:#134e4a;background-image:linear-gradient(135deg,#2e1065 0%,#0f766e 100%);border-radius:24px 24px 0 0;padding:28px 28px 26px;">
    <div style="font-family:${FONT};font-size:12px;font-weight:700;letter-spacing:3px;color:#fcd34d;">MASTERY · TIME &amp; MONEY</div>
    <div style="font-family:${FONT};font-size:13px;color:#c4b5fd;margin-top:6px;">${range}</div>
    <div style="font-family:${FONT};font-size:15px;color:#ede9fe;margin-top:22px;">Hi ${name},</div>
    <div style="font-family:${SERIF};font-size:28px;line-height:34px;font-weight:700;color:#ffffff;margin-top:6px;">${escapeHtml(story.title)}</div>
    <div style="font-family:${FONT};font-size:14px;line-height:21px;color:#ddd6fe;margin-top:8px;">${escapeHtml(story.sub)}</div>
  </td></tr>
  <tr><td height="14" style="font-size:0;line-height:0;">&nbsp;</td></tr>

  ${d.advice.length ? card(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${adviceRows(d.advice)}</table>`, 'Straight talk') : ''}

  ${card(timeBody, 'Your time')}

  ${card(`${moneyTiles}${moneyBody(d, money)}`, 'Your money')}

  <!-- CTA -->
  <tr><td align="center" style="padding:22px 24px 8px;">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      ${button(plannerUrl, 'Plan next week &rarr;', true)}
      <td width="10">&nbsp;</td>
      ${button(moneyUrl, 'Open Money', false)}
    </tr></table>
  </td></tr>

  <!-- Footer -->
  <tr><td align="center" style="padding:20px 24px 8px;font-family:${FONT};font-size:12px;line-height:19px;color:#9ca3af;">
    Sent every Sunday because the time &amp; money email is on for your account.<br>
    <a href="${settingsUrl}" style="color:#7c3aed;text-decoration:underline;">Switch it off in Profile &rarr; Notifications</a>
  </td></tr>

</table>
</td></tr>
</table>
</body>
</html>`

  const lines = [
    `Mastery · your time and money, ${range}`,
    '',
    `Hi ${d.displayName},`,
    `${story.title}. ${story.sub}`,
    '',
    ...(d.advice.length ? ['STRAIGHT TALK', ...d.advice.flatMap(a => [`- ${a.text}`, ...(a.action ? [`  Do this: ${a.action}`] : [])]), ''] : []),
    'YOUR TIME',
    `Planned: ${fmtMinutes(t.plannedMinutes)} (${t.plannedCount} events)`,
    `Done: ${fmtMinutes(t.doneMinutes)} (${t.doneCount} checked off${t.plannedCount ? `, ${donePct}%` : ''})`,
    `Work sessions: ${fmtMinutes(t.workMinutes)} (${t.workSessions})`,
    `Prayer: ${fmtMinutes(t.prayerMinutes)}`,
    ...t.byRole.filter(r => r.planned > 0).slice(0, 6).map(r => `  ${r.name}: ${fmtMinutes(r.done)} of ${fmtMinutes(r.planned)} done`),
    '',
    'YOUR MONEY',
    ...(m.entries
      ? [
          `Spent: ${money(m.totals.spent)} (last week ${money(d.moneyBefore.totals.spent)}), ${m.daysLogged} of ${d.days.length} days logged`,
          ...(m.totals.income > 0 ? [`Income: ${money(m.totals.income)}`] : []),
          ...(m.totals.saved > 0 ? [`Saved: ${money(m.totals.saved)}`] : []),
          ...m.top.map(c => `  ${c.name}: ${money(c.amount)} (${Math.round(c.share * 100)}%)`),
          ...(m.biggest ? [`Biggest expense: ${m.biggest.title}, ${money(m.biggest.amount)}`] : []),
        ]
      : ['Nothing was logged this week.']),
    ...(d.budget.week ? [`Weekly budget: ${money(d.budget.week.spent)} of ${money(d.budget.week.total)}`] : []),
    ...(d.budget.month ? [`This month so far: ${money(d.budget.month.spent)} of ${money(d.budget.month.total)}`] : []),
    '',
    `Plan next week: ${plannerUrl}`,
    `Switch this email off: ${settingsUrl}`,
  ]

  return { subject: `Time & money: ${story.title} · ${range}`, html, text: lines.join('\n') }
}
