'use client'

import { appLocale } from '@/lib/i18n'
import { useTranslation } from '@/contexts/TranslationContext'
import { HelpTip } from '@/components/ui/help-tip'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, Ban, CalendarClock, ChevronDown, ChevronRight, PartyPopper, Users } from 'lucide-react'
import type { Goal } from '@/lib/types'
import { cn } from '@/lib/utils'
import type { HelpTopic } from '@/lib/help'
import { inPeriod, isOverdue, type GoalPeriod } from '@/lib/goals'
import { addDays, daysBetween, parseDateKey, toLocalDateKey } from '@/lib/dates'
import { groupRolesByCategory, roleProgress, type Role, type RoleCategory } from '@/lib/roles'

type Scope = 'week' | 'month' | 'quarter' | 'year'
const SCOPE_PERIOD: Record<Scope, GoalPeriod> = { week: 'weekly', month: 'monthly', quarter: 'quarterly', year: 'yearly' }
const SCOPE_LABEL: Record<Scope, string> = { week: 'This week', month: 'This month', quarter: 'This quarter', year: 'This year' }
const SCOPE_TAB: Record<Scope, string> = { week: 'Week', month: 'Month', quarter: 'Quarter', year: 'Year' }

const STATUS = [
  { key: 'done', label: 'Done', bar: 'bg-emerald-500', dot: 'bg-emerald-500' },
  { key: 'doing', label: 'In progress', bar: 'bg-sky-500', dot: 'bg-sky-500' },
  { key: 'blocked', label: 'Blocked', bar: 'bg-orange-500', dot: 'bg-orange-500' },
  { key: 'to_do', label: 'Not started', bar: 'bg-zinc-300 dark:bg-zinc-600', dot: 'bg-zinc-300 dark:bg-zinc-600' },
] as const

type RoleGoal = Goal & { role_id?: string | null }

interface Props {
  goals: RoleGoal[]          // the goals in focus (all, one role, or unassigned)
  allGoals: RoleGoal[]       // every goal, for the roles summary
  roles: Role[]              // active roles
  roleCategories: RoleCategory[]
  rolesReady: boolean        // false until the roles database update is run
  userId: string | null
  focusRole: string          // 'all', a role id, or 'unassigned', the same filter as the rest of the page
  onOpenRoles: () => void
}

function Ring({ pct, size = 104 }: { pct: number; size?: number }) {
  const stroke = 10
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <svg width={size} height={size} className="-rotate-90 shrink-0" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-white/20" />
      <circle
        cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round"
        className="stroke-white transition-[stroke-dashoffset] duration-700"
        strokeDasharray={c} strokeDashoffset={c - (c * pct) / 100}
      />
    </svg>
  )
}

function SectionTitle({ title, right, help }: { title: string; right?: React.ReactNode; help?: HelpTopic }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <div className="flex items-center gap-0.5">
        <h3 className="text-[17px] font-extrabold tracking-tight">{title}</h3>
        {help && <HelpTip topic={help} align="left" className="-my-1" />}
      </div>
      {right}
    </div>
  )
}

const card = 'rounded-3xl bg-card border border-border/60 shadow-sm p-5'

export function GoalsOverview({ goals, allGoals, roles, roleCategories, rolesReady, userId, focusRole, onOpenRoles }: Props) {
  const { tr } = useTranslation()
  const [scope, setScope] = useState<Scope>('month')
  const [showAllAttention, setShowAllAttention] = useState(false)
  // Category folds in Your roles; the first one starts open
  const [openCats, setOpenCats] = useState<Record<string, boolean>>({})
  // Only ever rendered on the client after goals load, so reading the clock here is safe
  const [todayKey] = useState<string | null>(() => toLocalDateKey(new Date()))

  const total = goals.length
  const counts = useMemo(() => {
    const c = { done: 0, doing: 0, blocked: 0, to_do: 0 } as Record<Goal['status'], number>
    goals.forEach(g => { c[g.status] = (c[g.status] ?? 0) + 1 })
    return c
  }, [goals])
  const avgProgress = roleProgress(goals) ?? 0

  // ── Needs attention ──
  const attention = useMemo(() => {
    if (!todayKey) return []
    const soon = addDays(todayKey, 7)
    const items: { goal: Goal; kind: 'overdue' | 'blocked' | 'soon'; note: string }[] = []
    goals.forEach(g => {
      if (g.status === 'done') return
      const due = g.due_date?.slice(0, 10)
      if (isOverdue(g, todayKey)) {
        const d = daysBetween(due!, todayKey)
        items.push({ goal: g, kind: 'overdue', note: tr('{d} {d:day|days} late', { d }) })
      } else if (g.status === 'blocked') {
        items.push({ goal: g, kind: 'blocked', note: due ? tr('Due {value}', { value: parseDateKey(due).toLocaleDateString(appLocale(), { month: 'short', day: 'numeric' }) }) : tr('Blocked') })
      } else if (due && due <= soon) {
        const d = daysBetween(todayKey, due)
        items.push({ goal: g, kind: 'soon', note: d === 0 ? tr('Due today') : d === 1 ? tr('Due tomorrow') : tr('Due in {d} days', { d }) })
      }
    })
    const rank = { overdue: 0, blocked: 1, soon: 2 }
    return items.sort((a, b) => rank[a.kind] - rank[b.kind] || (a.goal.due_date ?? '9').localeCompare(b.goal.due_date ?? '9'))
  }, [goals, todayKey, tr])

  // ── Period momentum ──
  const scoped = useMemo(
    () => (todayKey ? goals.filter(g => g.due_date && inPeriod(parseDateKey(g.due_date.slice(0, 10)), SCOPE_PERIOD[scope])) : []),
    [goals, scope, todayKey],
  )
  const scopedDone = scoped.filter(g => g.status === 'done').length
  const scopedRate = scoped.length ? Math.round((scopedDone / scoped.length) * 100) : 0

  const chartData = useMemo(() => {
    if (!todayKey) return []
    const now = parseDateKey(todayKey)
    const dueOf = (g: Goal) => parseDateKey(g.due_date!.slice(0, 10))
    const bucket = (label: string, match: (d: Date) => boolean, current: boolean) => {
      const inB = scoped.filter(g => match(dueOf(g)))
      const done = inB.filter(g => g.status === 'done').length
      return { label, done, open: inB.length - done, current }
    }
    if (scope === 'week') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay())
      return Array.from({ length: 7 }, (_, i) => {
        const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
        return bucket(day.toLocaleDateString(appLocale(), { weekday: 'narrow' }), d => d.getTime() === day.getTime(), day.getTime() === now.getTime())
      })
    }
    if (scope === 'month') {
      const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
      const weeks = Math.ceil(days / 7)
      return Array.from({ length: weeks }, (_, i) =>
        bucket(`${i * 7 + 1}–${Math.min(days, i * 7 + 7)}`, d => Math.floor((d.getDate() - 1) / 7) === i, Math.floor((now.getDate() - 1) / 7) === i),
      )
    }
    const months = scope === 'quarter' ? [0, 1, 2].map(i => Math.floor(now.getMonth() / 3) * 3 + i) : Array.from({ length: 12 }, (_, i) => i)
    return months.map(m =>
      bucket(new Date(now.getFullYear(), m, 1).toLocaleDateString(appLocale(), { month: scope === 'year' ? 'narrow' : 'short' }), d => d.getMonth() === m, now.getMonth() === m),
    )
  }, [scoped, scope, todayKey])

  // Where a goal sits: its role, a partner's shared goal, or no role yet
  const roleById = useMemo(() => Object.fromEntries(roles.map(r => [r.id, r])), [roles])
  const bucketOf = (g: RoleGoal) =>
    g.role_id && roleById[g.role_id] ? g.role_id : userId && g.owner_id && g.owner_id !== userId ? 'shared' : 'none'

  // ── By role (period-scoped) ──
  const roleRows = useMemo(() => {
    const map = new Map<string, { key: string; name: string; emoji: string; color: string; total: number; done: number }>()
    scoped.forEach(g => {
      const key = bucketOf(g)
      const role = roleById[key]
      const row = map.get(key) ?? (role
        ? { key, name: role.name, emoji: role.emoji ?? '🎯', color: role.color, total: 0, done: 0 }
        : key === 'shared'
          ? { key, name: 'Shared with you', emoji: '🤝', color: '#94a3b8', total: 0, done: 0 }
          : { key, name: 'No role', emoji: '·', color: '#94a3b8', total: 0, done: 0 })
      row.total += 1
      if (g.status === 'done') row.done += 1
      map.set(key, row)
    })
    // Roles first, in your order; then shared and unassigned
    const order = (k: string) => (roleById[k] ? roles.indexOf(roleById[k]) : k === 'shared' ? 1e6 : 1e6 + 1)
    return [...map.values()].sort((a, b) => order(a.key) - order(b.key))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scoped, roles, roleById, userId])
  const maxRole = Math.max(1, ...roleRows.map(r => r.total))

  // ── Your roles (all goals, by category) ──
  const roleGroups = useMemo(() => {
    const goalsOf = (id: string) => allGoals.filter(g => g.role_id === id)
    return groupRolesByCategory(roles, roleCategories)
      .filter(gr => gr.roles.length > 0)
      .map(gr => ({
        category: gr.category,
        roles: gr.roles.map(r => {
          const list = goalsOf(r.id)
          return { role: r, count: list.length, done: list.filter(g => g.status === 'done').length, progress: roleProgress(list) }
        }),
      }))
  }, [roles, roleCategories, allGoals])
  const unassignedCount = useMemo(
    () => allGoals.filter(g => (!userId || g.owner_id === userId) && !(g.role_id && roleById[g.role_id])).length,
    [allGoals, userId, roleById],
  )

  // Your roles follows the focus role, so every number on the page agrees
  const shownGroups = focusRole === 'all'
    ? roleGroups
    : focusRole === 'unassigned'
      ? []
      : roleGroups.map(g => ({ ...g, roles: g.roles.filter(r => r.role.id === focusRole) })).filter(g => g.roles.length > 0)
  const showUnassigned = unassignedCount > 0 && (focusRole === 'all' || focusRole === 'unassigned')
  const shownAttention = showAllAttention ? attention : attention.slice(0, 3)

  return (
    <div className="space-y-4">
      {/* ── 1. Summary ── */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-violet-600 via-purple-700 to-indigo-800 p-5 text-white shadow-xl shadow-violet-500/20">
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex items-center gap-5">
          <div className="relative">
            <Ring pct={avgProgress} size={96} />
            <div className="absolute inset-0 grid place-items-center">
              <div className="text-center leading-none">
                <p className="text-2xl font-black">{avgProgress}%</p>
                <p className="mt-1 text-[10px] font-semibold text-white/85">{tr('avg progress')}</p>
              </div>
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-3xl font-black leading-tight">
              {counts.done}<span className="text-xl text-white/60"> / {total}</span>
            </p>
            <p className="text-sm font-semibold text-white/90">{tr('goals completed')}</p>
            {rolesReady && roles.length > 0 && (
              <p className="mt-2 inline-flex rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold">
                {tr('{r} {r:role|roles} · {c} {c:category|categories}', { r: roles.length, c: roleCategories.length })}
              </p>
            )}
            {total === 0 && <p className="mt-2 text-xs leading-snug text-white/90">{tr('No goals yet. Set your first one in the Goals tab.')}</p>}
          </div>
        </div>

        {total > 0 && (
          <div className="relative mt-5">
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/15">
              {STATUS.map(s => counts[s.key] > 0 && (
                <div key={s.key} className={cn(s.bar, 'h-full first:rounded-l-full last:rounded-r-full')} style={{ width: `${(counts[s.key] / total) * 100}%` }} />
              ))}
            </div>
            <div className="mt-3 grid grid-cols-4 gap-1">
              {STATUS.map(s => (
                <div key={s.key} className="text-center">
                  <p className="text-lg font-black leading-none">{counts[s.key]}</p>
                  <p className="mt-1 text-[11px] font-semibold leading-tight text-white/90">
                    <span className={cn('mr-1 inline-block h-1.5 w-1.5 rounded-full align-middle', s.dot)} />
                    {tr(s.label)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ── 2. Needs attention: the top three, the rest on request ── */}
      {total > 0 && (
        <section className={card}>
          <SectionTitle
            title={tr('Needs attention')}
            help="goals.attention"
            right={attention.length > 0 && <span className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-black text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">{attention.length}</span>}
          />
          {attention.length === 0 ? (
            <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 p-4 dark:bg-emerald-500/10">
              <PartyPopper className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">{tr('Nothing overdue, blocked or due this week. You\'re on top of it.')}</p>
            </div>
          ) : (
            <ul className="-mx-2">
              {shownAttention.map(({ goal, kind, note }) => {
                const Icon = kind === 'overdue' ? AlertTriangle : kind === 'blocked' ? Ban : CalendarClock
                const tone = kind === 'overdue'
                  ? 'bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300'
                  : kind === 'blocked'
                    ? 'bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300'
                    : 'bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300'
                return (
                  <li key={goal.id}>
                    <Link href={`/protected/goals/${goal.id}`} className="flex items-center gap-3 rounded-2xl px-2 py-2.5 transition hover:bg-muted/60 active:scale-[0.99]">
                      <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl', tone)}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-bold">{tr(goal.title)}</span>
                        <span className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span className="font-semibold">{note}</span>
                          {(goal.progress ?? 0) > 0 && <span>· {goal.progress}%</span>}
                        </span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
          {attention.length > 3 && (
            <button
              onClick={() => setShowAllAttention(v => !v)}
              className="mx-auto mt-1 block rounded-xl px-3 py-2 text-sm font-bold text-violet-600 hover:bg-muted/60 dark:text-violet-400"
            >
              {showAllAttention ? tr('Show less') : tr('See all {n}', { n: attention.length })}
            </button>
          )}
        </section>
      )}

      {/* ── 3. This period: momentum and the split by role in one card ── */}
      <section className={card}>
        <SectionTitle title={tr(SCOPE_LABEL[scope])} help="goals.momentum" />
        <div className="mb-4 grid grid-cols-4 gap-1 rounded-xl bg-muted/60 p-1">
          {(['week', 'month', 'quarter', 'year'] as const).map(s => (
            <button
              key={s}
              onClick={() => setScope(s)}
              aria-pressed={scope === s}
              className={cn(
                'rounded-lg py-2 text-[13px] font-semibold transition-all',
                scope === s ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {tr(SCOPE_TAB[s])}
            </button>
          ))}
        </div>
        <div className="mb-4 grid grid-cols-3 gap-2">
          {[
            { label: 'Due', value: scoped.length },
            { label: 'Done', value: scopedDone },
            { label: 'Rate', value: `${scopedRate}%` },
          ].map(s => (
            <div key={s.label} className="rounded-2xl bg-muted/50 px-3 py-2.5">
              <p className="text-xs font-semibold text-muted-foreground">{tr(s.label)}</p>
              <p className="text-xl font-black leading-tight">{s.value}</p>
            </div>
          ))}
        </div>
        {scoped.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">{tr('No goals due {toLowerCase}.', { toLowerCase: tr(SCOPE_LABEL[scope]).toLowerCase() })}</p>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 md:gap-8">
            <div>
              <div className="h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 4, right: 0, bottom: 0, left: -28 }} barCategoryGap="25%">
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'currentColor', opacity: 0.7 }} interval={0} />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'currentColor', opacity: 0.6 }} />
                    <Tooltip
                      cursor={{ fill: 'rgba(124,58,237,0.08)' }}
                      contentStyle={{ borderRadius: 12, border: '1px solid rgba(127,127,127,0.2)', fontSize: 12, background: 'hsl(var(--background))', color: 'hsl(var(--foreground))' }}
                    />
                    <Bar dataKey="done" name={tr('Done')} stackId="a" fill="#10b981" />
                    <Bar dataKey="open" name={tr('Open')} stackId="a" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex justify-center gap-4 text-xs font-semibold text-muted-foreground">
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500" />{tr('Done')}</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-violet-500" />{tr('Open')}</span>
              </div>
            </div>

            <div className="border-t border-border/60 pt-4 md:border-l md:border-t-0 md:pl-8 md:pt-0">
              <div className="mb-3 flex items-center gap-0.5">
                <p className="text-sm font-bold text-muted-foreground">{tr('By role')}</p>
                <HelpTip topic="goals.byRole" align="left" className="-my-1" />
              </div>
              <ul className="space-y-3.5">
                {roleRows.map(r => (
                  <li key={r.key}>
                    <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                      <span className="flex min-w-0 items-center gap-2 font-bold">
                        <span>{r.emoji}</span>
                        <span className={cn('truncate', !roleById[r.key] && 'text-muted-foreground')}>{tr(r.name)}</span>
                      </span>
                      <span className="shrink-0 text-xs font-semibold text-muted-foreground">{tr('{done}/{total} done', { done: r.done, total: r.total })}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div className="relative h-full rounded-full" style={{ width: `${(r.total / maxRole) * 100}%`, backgroundColor: `${r.color}40` }}>
                        <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(r.done / r.total) * 100}%`, backgroundColor: r.color }} />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </section>

      {/* ── 4. Your roles: every role's goals and progress, so a neglected role shows ── */}
      {rolesReady && (
        <section className={card}>
          <SectionTitle
            title={tr('Your roles')}
            help="goals.overviewRoles"
            right={roles.length > 0 && (
              <button onClick={onOpenRoles} className="flex items-center gap-0.5 rounded-lg px-1 py-1 text-sm font-bold text-violet-600 dark:text-violet-400">
                {tr('See all')}{' '}<ChevronRight className="h-4 w-4" />
              </button>
            )}
          />
          {roles.length === 0 ? (
            <button onClick={onOpenRoles} className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-border p-4 text-left transition hover:bg-muted/50">
              <Users className="h-5 w-5 shrink-0 text-violet-500" />
              <span className="text-sm font-semibold text-muted-foreground">{tr('Start with the roles you live in')}</span>
            </button>
          ) : (
            <div className="divide-y divide-border/60">
              {shownGroups.map((group, i) => {
                const key = group.category?.id ?? 'other'
                // A single focused role is always shown open
                const isOpen = shownGroups.length === 1 || (openCats[key] ?? i === 0)
                return (
                  <div key={key} className="py-1 first:pt-0">
                    <button
                      onClick={() => setOpenCats(o => ({ ...o, [key]: !isOpen }))}
                      aria-expanded={isOpen}
                      className="flex min-h-11 w-full items-center justify-between gap-2 text-left"
                    >
                      <span className="text-[13px] font-extrabold tracking-wide text-foreground/80">
                        {group.category ? `${group.category.emoji ?? ''} ${tr(group.category.name)}`.trim() : tr('Other roles')}
                        <span className="font-semibold text-muted-foreground"> · {tr('{value} {value:role|roles}', { value: group.roles.length })}</span>
                      </span>
                      <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', isOpen && 'rotate-180')} />
                    </button>
                    {isOpen && (
                      <ul className="space-y-3 pb-3 pt-1">
                        {group.roles.map(({ role, count, done, progress }) => (
                          <li key={role.id}>
                            <button onClick={onOpenRoles} className="flex w-full items-center gap-3 text-left">
                              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-lg" style={{ backgroundColor: `${role.color}22` }}>
                                {role.emoji || '🎯'}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center justify-between gap-2">
                                  <span className="truncate text-[15px] font-bold">{tr(role.name)}</span>
                                  {progress !== null && <span className="shrink-0 text-sm font-black">{progress}%</span>}
                                </span>
                                <span className="mt-1.5 block h-2 w-full overflow-hidden rounded-full bg-muted">
                                  <span className="block h-full rounded-full transition-all duration-700" style={{ width: `${progress ?? 0}%`, backgroundColor: role.color }} />
                                </span>
                                <span className={cn('mt-1 block text-xs', count ? 'text-muted-foreground' : 'font-semibold text-amber-600 dark:text-amber-400')}>
                                  {count ? tr('{count} {count:goal|goals} · {done} done', { count, done }) : tr('No goals yet')}
                                </span>
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )
              })}
              {showUnassigned && (
                <div className={shownGroups.length > 0 ? 'pt-3' : ''}>
                  <button onClick={onOpenRoles} className="flex w-full items-center justify-between rounded-2xl bg-muted/50 px-3 py-2.5 text-left text-sm font-semibold text-muted-foreground">
                    <span>{tr('{n} {n:goal|goals} without a role yet', { n: unassignedCount })}</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
