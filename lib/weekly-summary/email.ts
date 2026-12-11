import { parseDateKey } from '@/lib/dates'
import { fmtMinutes, fmtPct, translator, type Tr } from '@/lib/emailFormat'
import type { GoalLine, RangeStats, WeeklyData } from './stats'

export function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

// Wording and formatting for one reader: English as before ("Dec 6", "1h 30m"), or French
function kit(d: WeeklyData) {
  const lang = d.language
  const locale = lang === 'fr' ? 'fr-FR' : 'en-US'
  return {
    lang,
    tr: translator(lang),
    h: (mins: number) => fmtMinutes(mins, lang),
    p: (n: number) => fmtPct(n, lang),
    shortDate: (key: string) => parseDateKey(key).toLocaleDateString(locale, { month: 'short', day: 'numeric' }),
    weekday: (key: string) => parseDateKey(key).toLocaleDateString(locale, { weekday: 'narrow' }),
  }
}
type Kit = ReturnType<typeof kit>

// ── The one-line story of the week ────────────────────────────────────────────

export function headline(d: WeeklyData, k: Kit = kit(d)): { title: string; sub: string } {
  const { tr, h } = k
  const c = d.current
  const p = d.previous
  const active = c.activeDays.size
  const total = d.days.length
  if (active === 0 && c.tasksDone === 0) {
    return { title: tr('A quiet week'), sub: tr('Nothing logged, and that is okay. A fresh week starts today, and one small step is enough.') }
  }
  if (active >= total) {
    return { title: tr('Seven for seven'), sub: tr('You showed up every single day this week. That is how mastery is built.') }
  }
  const wins = [
    {
      gain: c.prayerMinutes - p.prayerMinutes, min: 10,
      title: (g: number) => tr('Prayer grew by {time}', { time: h(g) }),
      sub: tr('{time} in prayer, up from {before} the week before.', { time: h(c.prayerMinutes), before: h(p.prayerMinutes) }),
    },
    {
      gain: c.bibleChapters - p.bibleChapters, min: 3,
      title: (g: number) => tr('{n} more {n:chapter|chapters} of Scripture', { n: g }),
      sub: tr('{n} {n:chapter|chapters} read this week, against {before} last week.', { n: c.bibleChapters, before: p.bibleChapters }),
    },
    {
      gain: c.readingPages - p.readingPages, min: 20,
      title: (g: number) => tr('{n} more pages read', { n: g }),
      sub: tr('{n} pages this week, against {before} last week.', { n: c.readingPages, before: p.readingPages }),
    },
    {
      gain: c.tasksDone - p.tasksDone, min: 3,
      title: (g: number) => tr('{n} more {n:task|tasks} finished', { n: g }),
      sub: tr('{done} of {total} planned tasks done.', { done: c.tasksDone, total: c.totalTasks }),
    },
  ]
  const best = wins.filter(w => w.gain >= w.min).sort((a, b) => b.gain / b.min - a.gain / a.min)[0]
  if (best) return { title: best.title(best.gain), sub: best.sub }
  const prayerDays = Object.keys(c.prayerByDay).length
  if (prayerDays >= 5) return { title: tr('Faithful in prayer'), sub: tr('You prayed on {n} of {total} days. Steady wins.', { n: prayerDays, total }) }
  return {
    title: tr('{n} of {total} days with something done', { n: active, total }),
    sub: tr('Look at the week below, and pick one thing to build on.'),
  }
}

// ── Pieces ────────────────────────────────────────────────────────────────────

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
const SERIF = "Georgia,'Times New Roman',serif"

function delta(tr: Tr, cur: number, prev: number, format: (n: number) => string = n => String(n)) {
  const diff = cur - prev
  if (cur === 0 && prev === 0) return { text: tr('no change'), color: '#9ca3af' }
  if (diff === 0) return { text: tr('same as last week'), color: '#9ca3af' }
  return { text: tr('{arrow} {diff} vs last week', { arrow: diff > 0 ? '▲' : '▼', diff: format(Math.abs(diff)) }), color: diff > 0 ? '#15803d' : '#b45309' }
}

function statTile(o: { tr: Tr; label: string; value: string; note?: string; cur: number; prev: number; format?: (n: number) => string; accent: string; bg: string }) {
  const dl = delta(o.tr, o.cur, o.prev, o.format)
  return `<td width="50%" valign="top" style="padding:6px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${o.bg}" style="background-color:${o.bg};border-radius:16px;">
      <tr><td style="padding:16px 16px 14px;">
        <div style="font-family:${FONT};font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${o.accent};">${escapeHtml(o.label)}</div>
        <div style="font-family:${SERIF};font-size:32px;line-height:38px;font-weight:700;color:#1e1b4b;margin-top:4px;">${escapeHtml(o.value)}</div>
        ${o.note ? `<div style="font-family:${FONT};font-size:12px;color:#6b7280;margin-top:1px;">${escapeHtml(o.note)}</div>` : ''}
        <div style="font-family:${FONT};font-size:12px;font-weight:600;color:${dl.color};margin-top:6px;">${escapeHtml(dl.text)}</div>
      </td></tr>
    </table>
  </td>`
}

function activeDaysStrip(d: WeeklyData, k: Kit) {
  const cells = d.days.map(day => {
    const on = d.current.activeDays.has(day)
    return `<td align="center" style="padding:0 3px;">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td width="34" height="34" align="center" valign="middle" bgcolor="${on ? '#6d28d9' : '#ede9fe'}"
          style="background-color:${on ? '#6d28d9' : '#ede9fe'};border-radius:17px;font-family:${FONT};font-size:14px;font-weight:700;color:${on ? '#ffffff' : '#a78bfa'};">${on ? '✓' : '·'}</td>
      </tr></table>
      <div style="font-family:${FONT};font-size:11px;font-weight:600;color:#9ca3af;margin-top:5px;">${escapeHtml(k.weekday(day))}</div>
    </td>`
  }).join('')
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${cells}</tr></table>`
}

// Bar chart from table cells: no images, no CSS that email clients drop
function prayerBars(d: WeeklyData, k: Kit) {
  const mins = d.days.map(day => Math.round(d.current.prayerByDay[day] ?? 0))
  const max = Math.max(60, ...mins)
  const barColor = (m: number) => (m >= 60 ? '#22c55e' : m >= 30 ? '#f59e0b' : '#ef4444')
  const cols = d.days.map((day, i) => {
    const m = mins[i]
    const h = m === 0 ? 4 : Math.max(8, Math.round((m / max) * 84))
    return `<td align="center" valign="bottom" style="padding:0 3px;">
      <div style="font-family:${FONT};font-size:10px;font-weight:700;color:#6b7280;height:14px;line-height:14px;">${m > 0 ? m : ''}</div>
      <table role="presentation" width="26" cellpadding="0" cellspacing="0" style="margin-top:3px;"><tr>
        <td height="${h}" bgcolor="${m === 0 ? '#e5e7eb' : barColor(m)}" style="height:${h}px;background-color:${m === 0 ? '#e5e7eb' : barColor(m)};border-radius:6px;font-size:0;line-height:0;">&nbsp;</td>
      </tr></table>
      <div style="font-family:${FONT};font-size:11px;font-weight:600;color:#9ca3af;margin-top:5px;">${escapeHtml(k.weekday(day))}</div>
    </td>`
  }).join('')
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${cols}</tr></table>
  <div style="font-family:${FONT};font-size:11px;color:#9ca3af;margin-top:10px;text-align:center;">${escapeHtml(k.tr('minutes prayed each day'))} &nbsp;·&nbsp; <span style="color:#22c55e;">●</span> 60+ &nbsp;<span style="color:#f59e0b;">●</span> 30–59 &nbsp;<span style="color:#ef4444;">●</span> ${escapeHtml(k.tr('under 30'))}</div>`
}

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

function goalRows(goals: GoalLine[], tone: 'normal' | 'late', k: Kit) {
  return goals.map(g => `<tr>
    <td style="padding:8px 0;border-top:1px solid #f1eefb;font-family:${FONT};font-size:14px;color:#1f2937;">${escapeHtml(g.title)}</td>
    <td align="right" style="padding:8px 0 8px 12px;border-top:1px solid #f1eefb;font-family:${FONT};font-size:12px;font-weight:600;white-space:nowrap;color:${tone === 'late' ? '#b91c1c' : '#6b7280'};">${escapeHtml(tone === 'late' ? k.tr('was due {date}', { date: k.shortDate(g.due) }) : k.shortDate(g.due))}</td>
  </tr>`).join('')
}

function alsoLines(c: RangeStats, tr: Tr) {
  const items: string[] = []
  if (c.meditations) items.push(`📖 ${tr('{n} {n:meditation|meditations} written', { n: c.meditations })}`)
  if (c.reflections) items.push(`🌙 ${tr('{n} {n:evening reflection|evening reflections}', { n: c.reflections })}`)
  if (c.versesChosen) {
    items.push(`🧠 ${tr('{n} {n:memory verse|memory verses}', { n: c.versesChosen })}${c.versesMemorized ? tr(', {n} memorized', { n: c.versesMemorized }) : ''}`)
  }
  if (c.posts) items.push(`💬 ${tr('{n} {n:post|posts} shared', { n: c.posts })}`)
  if (c.prayersAnswered) items.push(`🙌 ${tr('{n} {n:prayer|prayers} answered. Praise God!', { n: c.prayersAnswered })}`)
  return items
}

const strong = (text: string, color = '#4c1d95') => `<strong style="color:${color};">${escapeHtml(text)}</strong>`

// ── The email ─────────────────────────────────────────────────────────────────

export function buildWeeklySummaryEmail(d: WeeklyData, appUrl: string): { subject: string; html: string; text: string } {
  const k = kit(d)
  const { tr, h } = k
  const c = d.current
  const p = d.previous
  const story = headline(d, k)
  const range = `${k.shortDate(d.weekStart)} – ${k.shortDate(d.weekEnd)}`
  const prayerDays = Object.keys(c.prayerByDay).length
  const taskPct = c.totalTasks > 0 ? Math.round((c.tasksDone / c.totalTasks) * 100) : 0
  const goalPct = c.goalsDue > 0 ? Math.round((c.goalsDueDone / c.goalsDue) * 100) : 0
  const also = alsoLines(c, tr)
  const settingsUrl = `${appUrl}/protected/profile`
  const total = d.days.length

  const preheader = tr('{title}. {prayer} in prayer, {n} {n:chapter|chapters} read, {tasks} {tasks:task|tasks} done.', {
    title: story.title, prayer: h(c.prayerMinutes), n: c.bibleChapters, tasks: c.tasksDone,
  })

  const goalsBody = `
    ${c.goalsDue > 0 ? `
      <div style="font-family:${FONT};font-size:15px;color:#1f2937;">${tr('{count} goals due this week are done.', { count: strong(tr('{n} of {total}', { n: c.goalsDueDone, total: c.goalsDue }), '#1f2937') })}</div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:10px 0 4px;"><tr>
        <td width="${Math.max(goalPct, 1)}%" height="8" bgcolor="#6d28d9" style="height:8px;background-color:#6d28d9;border-radius:4px;font-size:0;line-height:0;">&nbsp;</td>
        <td width="${Math.max(100 - goalPct, 1)}%" height="8" bgcolor="#ede9fe" style="height:8px;background-color:#ede9fe;font-size:0;line-height:0;">&nbsp;</td>
      </tr></table>` : `<div style="font-family:${FONT};font-size:14px;color:#6b7280;">${escapeHtml(tr('No goals were due this week.'))}</div>`}
    ${d.overdueCount > 0 ? `
      <div style="font-family:${FONT};font-size:13px;font-weight:700;color:#b91c1c;margin-top:16px;">⚠ ${escapeHtml(tr('{n} {n:goal|goals} overdue', { n: d.overdueCount }))}</div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${goalRows(d.overdueGoals, 'late', k)}</table>` : ''}
    ${d.nextWeekGoalCount > 0 ? `
      <div style="font-family:${FONT};font-size:13px;font-weight:700;color:#4c1d95;margin-top:16px;">${escapeHtml(tr('Coming up this week ({n})', { n: d.nextWeekGoalCount }))}</div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${goalRows(d.nextWeekGoals, 'normal', k)}</table>
      ${d.nextWeekGoalCount > d.nextWeekGoals.length ? `<div style="font-family:${FONT};font-size:12px;color:#9ca3af;margin-top:6px;">${escapeHtml(tr('and {n} more', { n: d.nextWeekGoalCount - d.nextWeekGoals.length }))}</div>` : ''}` : ''}`

  const html = `<!DOCTYPE html>
<html lang="${d.language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${escapeHtml(tr('Your week, {range}', { range }))}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f1fb;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#f4f1fb;font-size:1px;line-height:1px;">${escapeHtml(preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f4f1fb" style="background-color:#f4f1fb;">
<tr><td align="center" style="padding:24px 8px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;">

  <!-- Header -->
  <tr><td bgcolor="#4c1d95" style="background-color:#4c1d95;background-image:linear-gradient(135deg,#2e1065 0%,#6d28d9 100%);border-radius:24px 24px 0 0;padding:28px 28px 26px;">
    <div style="font-family:${FONT};font-size:12px;font-weight:700;letter-spacing:3px;color:#fcd34d;">${escapeHtml(tr('MASTERY · WEEKLY'))}</div>
    <div style="font-family:${FONT};font-size:13px;color:#c4b5fd;margin-top:6px;">${escapeHtml(range)}</div>
    <div style="font-family:${FONT};font-size:15px;color:#ede9fe;margin-top:22px;">${escapeHtml(tr('Hi {name},', { name: d.displayName }))}</div>
    <div style="font-family:${SERIF};font-size:30px;line-height:36px;font-weight:700;color:#ffffff;margin-top:6px;">${escapeHtml(story.title)}</div>
    <div style="font-family:${FONT};font-size:14px;line-height:21px;color:#ddd6fe;margin-top:8px;">${escapeHtml(story.sub)}</div>
  </td></tr>
  <tr><td height="14" style="font-size:0;line-height:0;">&nbsp;</td></tr>

  ${card(`${activeDaysStrip(d, k)}
    <div style="font-family:${FONT};font-size:13px;color:#6b7280;text-align:center;margin-top:14px;">${tr('{count} days with something done', { count: strong(tr('{n} of {total}', { n: c.activeDays.size, total })) })}${p.activeDays.size ? ` &nbsp;·&nbsp; ${escapeHtml(tr('last week {n}', { n: p.activeDays.size }))}` : ''}</div>`, tr('Days you showed up'))}

  <!-- Numbers -->
  <tr><td style="padding:0 18px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr>
        ${statTile({ tr, label: `🙏 ${tr('Prayer')}`, value: h(c.prayerMinutes), note: tr('{n} {n:day|days} prayed', { n: prayerDays }), cur: c.prayerMinutes, prev: p.prayerMinutes, format: h, accent: '#7c3aed', bg: '#f5f3ff' })}
        ${statTile({ tr, label: `✝ ${tr('Scripture')}`, value: String(c.bibleChapters), note: tr('{n:chapter read|chapters read}', { n: c.bibleChapters }), cur: c.bibleChapters, prev: p.bibleChapters, accent: '#b45309', bg: '#fffbeb' })}
      </tr>
      <tr>
        ${statTile({ tr, label: `📚 ${k.lang === 'fr' ? 'Lecture' : 'Reading'}`, value: String(c.readingPages), note: tr('{n:page read|pages read}', { n: c.readingPages }), cur: c.readingPages, prev: p.readingPages, accent: '#0369a1', bg: '#f0f9ff' })}
        ${statTile({ tr, label: `✅ ${tr('Tasks')}`, value: `${c.tasksDone}/${c.totalTasks}`, note: c.totalTasks > 0 ? tr('{pct} done', { pct: k.p(taskPct) }) : tr('none planned'), cur: c.tasksDone, prev: p.tasksDone, accent: '#15803d', bg: '#f0fdf4' })}
      </tr>
    </table>
  </td></tr>
  <tr><td height="6" style="font-size:0;line-height:0;">&nbsp;</td></tr>

  ${card(prayerBars(d, k), tr('Prayer, day by day'))}

  ${also.length ? card(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${also.map(line => `<tr><td style="padding:5px 0;font-family:${FONT};font-size:14px;color:#1f2937;">${escapeHtml(line)}</td></tr>`).join('')}</table>`, tr('Also this week')) : ''}

  ${card(goalsBody, tr('Goals'))}

  ${d.unreadCount > 0 ? `<tr><td style="padding:6px 24px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#fef3c7" style="background-color:#fef3c7;border-radius:14px;"><tr>
      <td style="padding:14px 18px;font-family:${FONT};font-size:14px;color:#92400e;">📬 ${tr('You have {count} waiting.', { count: strong(tr('{n} {n:unread notification|unread notifications}', { n: d.unreadCount }), '#92400e') })}</td>
    </tr></table></td></tr>` : ''}

  <!-- CTA -->
  <tr><td align="center" style="padding:22px 24px 8px;">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td align="center" bgcolor="#6d28d9" style="background-color:#6d28d9;border-radius:14px;">
        <a href="${appUrl}/protected" style="display:inline-block;padding:15px 34px;font-family:${FONT};font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;">${escapeHtml(tr('Open Mastery'))} &rarr;</a>
      </td>
    </tr></table>
  </td></tr>

  <!-- Footer -->
  <tr><td align="center" style="padding:20px 24px 8px;font-family:${FONT};font-size:12px;line-height:19px;color:#9ca3af;">
    ${escapeHtml(tr('Sent every Sunday because the weekly summary is on for your account.'))}<br>
    <a href="${settingsUrl}" style="color:#7c3aed;text-decoration:underline;">${escapeHtml(tr('Switch it off in Profile → Notifications'))}</a>
  </td></tr>

</table>
</td></tr>
</table>
</body>
</html>`

  const titles = (goals: GoalLine[]) => goals.map(g => g.title).join(', ')
  const lines = [
    tr('Mastery · your week, {range}', { range }),
    '',
    tr('Hi {name},', { name: d.displayName }),
    `${story.title}. ${story.sub}`,
    '',
    tr('Days with something done: {n} of {total}', { n: c.activeDays.size, total }),
    tr('Prayer: {time} on {n} {n:day|days} (last week {before})', { time: h(c.prayerMinutes), n: prayerDays, before: h(p.prayerMinutes) }),
    tr('Scripture: {n} {n:chapter|chapters} (last week {before})', { n: c.bibleChapters, before: p.bibleChapters }),
    tr('Reading: {n} {n:page|pages} (last week {before})', { n: c.readingPages, before: p.readingPages }),
    tr('Tasks: {done} of {total} done (last week {before})', { done: c.tasksDone, total: c.totalTasks, before: p.tasksDone }),
    ...also.map(l => l.replace(/^\S+\s/, '')),
    '',
    c.goalsDue > 0
      ? tr('Goals due this week: {done} of {total} done', { done: c.goalsDueDone, total: c.goalsDue })
      : tr('No goals were due this week.'),
    ...(d.overdueCount
      ? [tr('Overdue: {list}', { list: d.overdueCount > 3 ? tr('{list} and {n} more', { list: titles(d.overdueGoals), n: d.overdueCount - 3 }) : titles(d.overdueGoals) })]
      : []),
    ...(d.nextWeekGoalCount ? [tr('Coming up: {list}', { list: d.nextWeekGoals.map(g => `${g.title} (${k.shortDate(g.due)})`).join(', ') })] : []),
    '',
    tr('Open Mastery: {url}', { url: `${appUrl}/protected` }),
    tr('Switch this email off: {url}', { url: settingsUrl }),
  ]

  return { subject: tr('Your week: {title} · {range}', { title: story.title, range }), html, text: lines.join('\n') }
}
