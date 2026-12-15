'use client'

import { useTranslation } from '@/contexts/TranslationContext'
import { HelpTip } from '@/components/ui/help-tip'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Goal } from '@/lib/types'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Plus } from 'lucide-react'
import { NewGoalForm, GoalCategory } from '@/components/goals/NewGoalForm'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import GoalsTab from '@/components/goals/GoalsTab'
import { GoalsOverview } from '@/components/goals/GoalsOverview'
import LifeStatementCard from '@/components/goals/LifeStatementCard'
import RolesView, { RolesHeaderActions, type RolePanel } from '@/components/goals/roles/RolesView'
import WeekView from '@/components/goals/roles/WeekView'
import { cn } from '@/lib/utils'
import type { GoalPeriod } from '@/lib/goals'
import { groupRolesByCategory, loadCategories, loadRoles, sortRoles, type Role, type RoleCategory } from '@/lib/roles'

export interface Vision {
  id: string
  title: string
  description?: string
  color: string
  emoji: string | null
  target_date: string | null
  is_archived: boolean
  created_at?: string
}

// Goals, organised Covey's way: Roles (each with a mission and vision) → Goals,
// with a weekly plan of big rocks per role. Your overall life mission and vision
// sit above everything, and older visions are kept under the Roles tab.
const TAB_LABEL = { overview: 'Overview', roles: 'Roles', goals: 'Goals', week: 'Week' } as const

export default function GoalsPage() {
  const { tr } = useTranslation()
  const supabase = createClient()

  const [goals, setGoals] = useState<Goal[]>([])
  const [categories, setCategories] = useState<any[]>([])
  const [visions, setVisions] = useState<Vision[]>([])
  const [roles, setRoles] = useState<Role[]>([])
  const [roleCategories, setRoleCategories] = useState<RoleCategory[]>([])
  const [rolesReady, setRolesReady] = useState(true)
  const [loading, setLoading] = useState(true)
  const [showNew, setShowNew] = useState(false)
  const [newGoalRole, setNewGoalRole] = useState<string | undefined>(undefined)
  const [view, setView] = useState<GoalPeriod>('monthly')
  const [tab, setTabOnly] = useState('roles')
  // What the Roles tab has open: its "+" and "⋯" are in the header of this page
  const [rolePanel, setRolePanel] = useState<RolePanel | null>(null)
  // Coming back to the Roles tab always starts on your roles
  const setTab = useCallback((next: string) => {
    setTabOnly(next)
    setRolePanel(null)
    // Kept in the address, so coming back from a goal lands on the tab you left
    window.history.replaceState(null, '', `?tab=${next}`)
  }, [])
  // Links can open a tab directly, e.g. /protected/goals?tab=week from the planner
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('tab')
    if (wanted && ['overview', 'roles', 'goals', 'week'].includes(wanted)) setTab(wanted)
  }, [setTab])
  // 'all', a role id, or 'unassigned' (your goals with no role yet)
  const [focusRole, setFocusRole] = useState<string>('all')
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)

  const loadAll = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return setLoading(false)
    setCurrentUserId(user.id)

    // Roles load on their own, so the goals still show before the roles migration is run
    const [gRes, cRes, vRes, rRes] = await Promise.all([
      supabase
        .from('goals')
        .select('*, goal_categories(*), visions(*)')
        .or(`owner_id.eq.${user.id},partner_id.eq.${user.id}`)
        .order('created_at', { ascending: false }),
      supabase.from('goal_categories').select('*').eq('user_id', user.id),
      supabase.from('visions').select('*').eq('owner_id', user.id).order('created_at', { ascending: false }),
      loadRoles(supabase, user.id),
    ])

    setGoals(gRes.data ?? [])
    setCategories(cRes.data ?? [])
    setVisions(vRes.data ?? [])
    setRoles(rRes.roles)
    setRolesReady(rRes.ready)
    if (rRes.ready) setRoleCategories(await loadCategories(supabase, user.id, rRes.roles.length > 0))
    setLoading(false)
  }

  useEffect(() => {
    loadAll()
  }, [])

  const uiCategories: GoalCategory[] = useMemo(
    () =>
      categories.map(c => ({
        id: c.id,
        name: c.name,
        color: c.color,
        emoji: c.emoji ?? undefined,
      })),
    [categories]
  )

  const activeRoles = useMemo(() => sortRoles(roles.filter(r => !r.is_archived)), [roles])
  const roleIds = useMemo(() => new Set(activeRoles.map(r => r.id)), [activeRoles])
  const focusGroups = useMemo(() => groupRolesByCategory(activeRoles, roleCategories), [activeRoles, roleCategories])

  // The focus role applies to the whole page: stats, charts and lists
  const focusGoals = useMemo(() => {
    if (focusRole === 'all') return goals
    if (focusRole === 'unassigned') return goals.filter(g => g.owner_id === currentUserId && !(g.role_id && roleIds.has(g.role_id)))
    return goals.filter(g => g.role_id === focusRole)
  }, [goals, focusRole, currentUserId, roleIds])

  const openNewGoal = (roleId?: string) => {
    setNewGoalRole(roleId ?? (focusRole !== 'all' && focusRole !== 'unassigned' ? focusRole : undefined))
    setShowNew(true)
  }

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center text-muted-foreground animate-pulse font-black uppercase">
        {tr('Loading Architecture')}
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-4">
      <header className="flex min-h-10 items-center gap-1">
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight">{tr('Goals & Roles')}</h1>
        <HelpTip topic={tab === 'goals' ? 'goals.list' : tab === 'week' ? 'goals.week' : 'goals.page'} align="left" />
        {tab === 'roles' && rolesReady && (
          <div className="ml-auto"><RolesHeaderActions archivedCount={roles.filter(r => r.is_archived).length} onPanel={setRolePanel} /></div>
        )}
        {tab === 'goals' && (
          <button onClick={() => openNewGoal()} aria-label={tr('New Goal')} className="ml-auto grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted/60 hover:bg-muted"><Plus className="h-5 w-5" /></button>
        )}
      </header>

      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList className="grid grid-cols-4 h-12">
          {(['overview', 'roles', 'goals', 'week'] as const).map(value => (
            <TabsTrigger key={value} value={value} className="h-full text-[13px] font-semibold">
              {tr(TAB_LABEL[value])}
            </TabsTrigger>
          ))}
        </TabsList>

        {/* Your overall mission and vision: one quiet line here, tap to read or edit */}
        <LifeStatementCard variant="goals" />

        {/* Focus role: shared with the Goals tab, which has its own picker */}
        {rolesReady && activeRoles.length > 0 && tab === 'overview' && (
          <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0 [scrollbar-width:none]">
            {[
              { id: 'all', label: tr('All roles') },
              ...focusGroups.flatMap(g => g.roles.map(r => ({ id: r.id, label: `${r.emoji ?? ''} ${tr(r.name)}`.trim() }))),
              { id: 'unassigned', label: tr('No role') },
            ].map(c => (
              <button
                key={c.id}
                onClick={() => setFocusRole(c.id)}
                aria-pressed={focusRole === c.id}
                className={cn(
                  'h-9 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold transition',
                  focusRole === c.id
                    ? 'border-violet-600 bg-violet-600 text-white'
                    : 'border-border bg-card text-foreground/80 hover:bg-muted',
                )}
              >
                {c.label}
              </button>
            ))}
            <HelpTip topic="goals.focus" align="right" className="shrink-0" />
          </div>
        )}

        <TabsContent value="overview" className="space-y-6">
          <GoalsOverview
            goals={focusGoals}
            allGoals={goals}
            roles={activeRoles}
            roleCategories={roleCategories}
            rolesReady={rolesReady}
            userId={currentUserId}
            focusRole={focusRole}
            onOpenRoles={() => setTab('roles')}
          />
        </TabsContent>

        <TabsContent value="roles" className="space-y-6">
          {currentUserId && (
            <RolesView
              userId={currentUserId}
              ready={rolesReady}
              roles={roles}
              roleCategories={roleCategories}
              goals={goals}
              visions={visions}
              categories={uiCategories}
              onRolesChange={setRoles}
              onCategoriesChange={setRoleCategories}
              onGoalsMoved={(ids, roleId) => setGoals(gs => gs.map(g => (ids.includes(g.id) ? { ...g, role_id: roleId } : g)))}
              onAddGoal={roleId => openNewGoal(roleId)}
              onRefresh={loadAll}
              panel={rolePanel}
              onPanel={setRolePanel}
            />
          )}
        </TabsContent>

        <TabsContent value="goals">
          {currentUserId && (
            <GoalsTab
              goals={focusGoals}
              roles={activeRoles}
              roleCategories={roleCategories}
              userId={currentUserId}
              focusRole={focusRole}
              onFocusRole={setFocusRole}
              period={view}
              onPeriod={setView}
              onUpdated={goal => setGoals(g => g.map(x => (x.id === goal.id ? goal : x)))}
              onAdd={() => openNewGoal()}
            />
          )}
        </TabsContent>

        <TabsContent value="week" className="space-y-6">
          {currentUserId && (
            <WeekView userId={currentUserId} ready={rolesReady} roles={roles} categories={roleCategories} goals={goals} columns />
          )}
        </TabsContent>
      </Tabs>

      {/* New goal: from the Goals tab, or "Goal for this role" on a role */}
      <Dialog open={showNew} onOpenChange={setShowNew}>
        <DialogContent className="w-[95vw] max-w-lg max-h-[90svh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-black text-xl uppercase tracking-tight">{tr('New Goal')}</DialogTitle>
            <DialogDescription className="sr-only">{tr('Create a new goal')}</DialogDescription>
          </DialogHeader>
          <NewGoalForm
            key={newGoalRole ?? 'none'}
            categories={uiCategories}
            visions={visions}
            roles={rolesReady ? roles : undefined}
            initialRoleId={newGoalRole}
            onCancel={() => setShowNew(false)}
            onCreated={g => {
              setGoals([g, ...goals])
              setShowNew(false)
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}

