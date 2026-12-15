'use client'

import { useTranslation } from '@/contexts/TranslationContext'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Archive, ArchiveRestore, BookOpen, ChevronLeft, ChevronRight, Layers, MoreHorizontal, Mountain, Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { Vision } from '@/app/protected/goals/page'
import type { GoalCategory } from '@/components/goals/NewGoalForm'
import { VisionListView } from '@/components/goals/VisionListView'
import { VisionCreator } from '@/components/goals/VisionCreator'
import { HelpTip } from '@/components/ui/help-tip'
import { HELP, type HelpTopic } from '@/lib/help'
import { HELP_FR } from '@/lib/helpFr'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { sortGoals } from '@/lib/goals'
import { cn } from '@/lib/utils'
import { NEEDS_UPDATE, groupGoals, groupRolesByCategory, isMissingRoles, roleProgress, sortRoles, tooManyRoles, ROLE_SOFT_LIMIT, type Role, type RoleCategory } from '@/lib/roles'
import RoleEditor from './RoleEditor'
import CategoryManager from './CategoryManager'
import RoleSheet from './RoleSheet'
import { GoalRow, RoleRing, type RoleGoal } from './RoleParts'

// What is open over (or instead of) the tiles. The page holds it, because the "+" and the
// "⋯" that open most of these sit in the page header.
export type RolePanel = 'new' | 'categories' | 'about' | 'archived' | 'visions' | 'unassigned' | 'shared'

interface Props {
  userId: string
  ready: boolean
  roles: Role[]
  roleCategories: RoleCategory[]
  goals: RoleGoal[]
  visions: Vision[]
  categories: GoalCategory[]
  onRolesChange: (roles: Role[]) => void
  onCategoriesChange: (categories: RoleCategory[]) => void
  onGoalsMoved: (goalIds: string[], roleId: string) => void
  onAddGoal: (roleId: string) => void
  onRefresh: () => void
  panel: RolePanel | null
  onPanel: (panel: RolePanel | null) => void
}

// Your roles as tiles: the ring is how far the goals are, and a tap opens the role.
export default function RolesView({ userId, ready, roles, roleCategories, goals, visions, categories, onRolesChange, onCategoriesChange, onGoalsMoved, onAddGoal, onRefresh, panel, onPanel }: Props) {
  const { tr, language } = useTranslation()
  const [addingIn, setAddingIn] = useState<string | null>(null)
  const [editing, setEditing] = useState<Role | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<Role | null>(null)
  const [busy, setBusy] = useState(false)

  const active = useMemo(() => sortRoles(roles.filter(r => !r.is_archived)), [roles])
  const byCategory = useMemo(() => groupRolesByCategory(active, roleCategories), [active, roleCategories])
  const roleCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const r of roles) if (r.category_id) counts[r.category_id] = (counts[r.category_id] ?? 0) + 1
    return counts
  }, [roles])
  const archived = useMemo(() => roles.filter(r => r.is_archived), [roles])
  // Only active roles hold goals here; an archived role's goals wait with those that have no role, to be refiled
  const groups = useMemo(() => groupGoals(goals, userId, active), [goals, userId, active])
  const visionById = useMemo(() => Object.fromEntries(visions.map(v => [v.id, v])), [visions])

  const replaceRole = (role: Role) => onRolesChange(roles.some(r => r.id === role.id) ? roles.map(r => (r.id === role.id ? role : r)) : [...roles, role])

  async function updateRole(role: Role, values: Partial<Role>) {
    const { data, error } = await createClient().from('roles').update(values).eq('id', role.id).select('*').single()
    if (error || !data) { toast.error(isMissingRoles(error?.message) ? NEEDS_UPDATE : tr('Couldn\'t update the role')); return false }
    replaceRole(data as Role)
    return true
  }

  // Swap places with the neighbour, then save the whole order so it stays tidy
  async function move(role: Role, list: Role[], dir: -1 | 1) {
    const i = list.findIndex(r => r.id === role.id)
    const j = i + dir
    if (j < 0 || j >= list.length) return
    const order = [...list]
    ;[order[i], order[j]] = [order[j], order[i]]
    const supabase = createClient()
    const results = await Promise.all(order.map((r, idx) => supabase.from('roles').update({ sort_order: idx }).eq('id', r.id).select('id')))
    if (results.some(r => r.error || !r.data?.length)) { toast.error(tr('Couldn\'t reorder')); return }
    onRolesChange(roles.map(r => {
      const idx = order.findIndex(o => o.id === r.id)
      return idx >= 0 ? { ...r, sort_order: idx } : r
    }))
  }

  async function confirmDelete() {
    if (!deleting) return
    setBusy(true)
    const { data, error } = await createClient().from('roles').delete().eq('id', deleting.id).select('id')
    setBusy(false)
    if (error || !data?.length) { toast.error(tr('Couldn\'t delete the role')); return }
    // Its goals lose their role in the database (on delete set null); mirror that here
    onRolesChange(roles.filter(r => r.id !== deleting.id))
    onRefresh()
    toast.success(tr('{name} deleted. Its goals are kept, with no role.', { name: tr(deleting.name) }))
    setDeleting(null)
  }

  async function moveGoals(ids: string[], roleId: string) {
    if (!ids.length || !roleId) return
    const { data, error } = await createClient().from('goals').update({ role_id: roleId }).in('id', ids).select('id')
    if (error || !data?.length) { toast.error(isMissingRoles(error?.message) ? NEEDS_UPDATE : tr('Couldn\'t move the goals')); return }
    onGoalsMoved(data.map(r => r.id as string), roleId)
    const role = roles.find(r => r.id === roleId)
    toast.success(tr('{dataCount} {dataCount:goal|goals} moved to {value2} {value3}', { dataCount: data.length, value2: role?.emoji ?? '', value3: role ? tr(role.name) : tr('the role') }))
  }

  // A list that has just been emptied has nothing left to show: back to the tiles
  const emptied = (panel === 'unassigned' && !groups.unassignedCount) || (panel === 'shared' && !groups.shared.length) || (panel === 'archived' && !archived.length)
  useEffect(() => { if (emptied) onPanel(null) }, [emptied, onPanel])

  const oldVisions = (
    <div className="space-y-4">
      <div className="flex justify-end"><VisionCreator onCreated={onRefresh} /></div>
      <VisionListView goals={goals} visions={visions} categories={categories} currentUserId={userId} onRefresh={onRefresh} />
    </div>
  )

  if (!ready) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
          <p className="font-bold">{tr('Roles are almost ready')}</p>
          <p className="mt-1 text-xs leading-relaxed">{tr('They need a quick database update: run the roles migration in Supabase. Your goals and visions keep working meanwhile.')}</p>
        </div>
        {oldVisions}
      </div>
    )
  }

  const addRole = (categoryId: string | null) => { setAddingIn(categoryId); onPanel('new') }
  const closeEditor = () => { setAddingIn(null); setEditing(null); if (panel === 'new') onPanel(null) }
  const opened = active.find(r => r.id === openId)
  const openedGroup = opened ? byCategory.find(g => g.roles.some(r => r.id === opened.id))?.roles ?? [] : []

  return (
    <div>
      {panel === 'unassigned' && !emptied ? (
        <SubPage title={tr('Goals with no role')} text={tr('Move each one into the role it serves.')} help="goals.unassigned" onBack={() => onPanel(null)}>
          <div className="space-y-6">
            {Object.entries(groups.unassigned).map(([visionId, list]) => {
              const vision = visionId ? visionById[visionId] : null
              return (
                <section key={visionId || 'none'}>
                  <div className="mb-1 flex min-h-9 items-center justify-between gap-3">
                    <h4 className="min-w-0 truncate text-[13px] font-semibold text-muted-foreground">{vision ? `${vision.emoji ?? '✨'} ${vision.title}` : tr('No vision')}</h4>
                    {active.length > 0 && list.length > 1 && <RoleSelect wide label={tr('Move all to')} roles={active} onPick={roleId => moveGoals(list.map(g => g.id), roleId)} />}
                  </div>
                  <ul>
                    {sortGoals(list).map(g => (
                      <li key={g.id} className="flex items-center gap-4">
                        <div className="min-w-0 flex-1"><GoalRow goal={g} /></div>
                        {active.length > 0 && <RoleSelect label={tr('Move')} roles={active} onPick={roleId => moveGoals([g.id], roleId)} />}
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })}
            {active.length === 0 && <p className="text-sm text-muted-foreground">{tr('Add a role first, then move these goals into it.')}</p>}
          </div>
        </SubPage>
      ) : panel === 'shared' && !emptied ? (
        <SubPage title={tr('Shared with you')} text={tr('Your partner\'s goals that you share. They sit in your partner\'s roles.')} onBack={() => onPanel(null)}>
          <ul>{sortGoals(groups.shared).map(g => <li key={g.id}><GoalRow goal={g} /></li>)}</ul>
        </SubPage>
      ) : panel === 'archived' && !emptied ? (
        <SubPage title={tr('Archived roles')} onBack={() => onPanel(null)}>
          <ul className="space-y-1">
            {archived.map(r => {
              const n = goals.filter(g => g.role_id === r.id && g.owner_id === userId).length
              return (
                <li key={r.id} className="flex min-h-12 items-center gap-3">
                  <span className="text-xl" aria-hidden>{r.emoji ?? '🎯'}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium">{tr(r.name)}</span>
                    {n > 0 && <span className="block text-xs text-muted-foreground">{tr('{n} {n:goal|goals} with no role meanwhile', { n })}</span>}
                  </span>
                  <button onClick={() => updateRole(r, { is_archived: false, sort_order: active.length }).then(ok => ok && toast.success(tr('{name} restored', { name: tr(r.name) })))} className="flex h-10 items-center gap-1.5 text-sm font-semibold text-violet-700 dark:text-violet-300">
                    <ArchiveRestore className="h-4 w-4" />{' '}{tr('Restore')}
                  </button>
                </li>
              )
            })}
          </ul>
        </SubPage>
      ) : panel === 'visions' ? (
        <SubPage title={tr('Older visions')} text={tr('Your visions from before roles, still here.')} help="goals.visions" onBack={() => onPanel(null)}>
          {oldVisions}
        </SubPage>
      ) : (
        <div className="space-y-6">
          {active.length === 0 && (
            <button onClick={() => addRole(null)} className="w-full rounded-[20px] bg-violet-50 p-5 text-left dark:bg-violet-950/40">
              <p className="text-[15px] font-bold">{tr('Start with the roles you live in')}</p>
              <p className="mt-1 text-sm text-muted-foreground">{tr('For example Disciple, Spouse, Parent, Professional. Then give each one a mission, a vision and a few goals.')}</p>
            </button>
          )}

          {/* Two categories side by side on a computer */}
          <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
          {byCategory.map(group => (
            <section key={group.category?.id ?? 'other'} className="min-w-0">
              <h3 className="mb-2.5 truncate text-[13px] font-semibold text-muted-foreground">{group.category ? tr(group.category.name) : tr('Other roles')}</h3>
              <div className="grid grid-cols-3 gap-2.5">
                {group.roles.map(role => {
                  const list = groups.byRole[role.id] ?? []
                  const progress = roleProgress(list)
                  return (
                    <button key={role.id} onClick={() => setOpenId(role.id)} aria-haspopup="dialog"
                      className="flex min-h-[136px] flex-col items-center justify-center rounded-[20px] bg-muted/60 px-1 py-3 text-center transition hover:bg-muted active:scale-[0.98]">
                      <RoleRing emoji={role.emoji} color={role.color} progress={progress} />
                      <span className="mt-2 line-clamp-2 w-full break-words text-[13px] font-semibold leading-tight sm:text-sm">{tr(role.name)}</span>
                      <span className="mt-0.5 text-xs text-muted-foreground">
                        {list.length ? tr('{n} {n:goal|goals}', { n: list.length }) : tr('No goals yet')}
                        {progress !== null && <span className="sr-only">, {progress}%</span>}
                      </span>
                    </button>
                  )
                })}
                {/* An unfinished row leaves room to add the next role to this category */}
                {group.category && (group.roles.length === 0 || group.roles.length % 3 !== 0) && (
                  <button onClick={() => addRole(group.category!.id)} aria-label={tr('Add a role in {name}', { name: tr(group.category.name) })}
                    className={cn('grid place-items-center rounded-[20px] border border-dashed border-foreground/15 text-muted-foreground transition hover:bg-muted/60 hover:text-foreground', group.roles.length ? 'min-h-[136px]' : 'min-h-16')}>
                    <Plus className="h-5 w-5" />
                  </button>
                )}
              </div>
            </section>
          ))}
          </div>

          {(groups.unassignedCount > 0 || groups.shared.length > 0) && (
            <div>
              {groups.unassignedCount > 0 && (
                <QuietLine text={tr('{n} {n:goal has|goals have} no role yet', { n: groups.unassignedCount })} action={tr('Sort them')} onClick={() => onPanel('unassigned')} />
              )}
              {groups.shared.length > 0 && (
                <QuietLine text={tr('{n} {n:goal|goals} shared with you', { n: groups.shared.length })} action={tr('See them')} onClick={() => onPanel('shared')} />
              )}
            </div>
          )}
        </div>
      )}

      {opened && (
        <RoleSheet
          key={opened.id}
          role={opened}
          goals={groups.byRole[opened.id] ?? []}
          first={openedGroup[0]?.id === opened.id}
          last={openedGroup[openedGroup.length - 1]?.id === opened.id}
          onClose={() => setOpenId(null)}
          onEdit={() => setEditing(opened)}
          onAddGoal={() => onAddGoal(opened.id)}
          onMove={dir => move(opened, openedGroup, dir)}
          onArchive={() => updateRole(opened, { is_archived: true }).then(ok => ok && toast.success(tr('{name} archived', { name: tr(opened.name) })))}
          onDelete={() => setDeleting(opened)}
        />
      )}

      {/* Why the page is built around roles */}
      <Dialog open={panel === 'about'} onOpenChange={o => { if (!o) onPanel(null) }}>
        <DialogContent className="rounded-[28px] sm:max-w-md">
          <DialogHeader className="text-left">
            <DialogTitle className="text-xl font-bold tracking-tight">{tr('About roles')}</DialogTitle>
            <DialogDescription className="text-sm leading-relaxed">
              {(language === 'fr' ? HELP_FR : HELP)['goals.roles'].text}
            </DialogDescription>
          </DialogHeader>
          <p className="font-serif text-[15px] italic leading-relaxed">
            {tr('We believe vision starts with identity: who you are before what you do. Inspired by Stephen R. Covey\'s')}{' '}
            <span className="font-semibold not-italic">{tr('The 7 Habits of Highly Effective People')}</span>{tr(', every goal here grows out of a role you live in.')}
          </p>
          {tooManyRoles(active.length) && (
            <p className="text-sm text-muted-foreground">
              {tr('You have {activeCount} roles. Covey suggests about {ROLE_SOFT_LIMIT} so each gets real attention; consider joining or archiving some.', { activeCount: active.length, ROLE_SOFT_LIMIT: ROLE_SOFT_LIMIT })}
            </p>
          )}
        </DialogContent>
      </Dialog>

      <RoleEditor
        open={panel === 'new' || !!editing}
        role={editing}
        userId={userId}
        activeCount={active.length}
        existingNames={roles.map(r => r.name)}
        categories={roleCategories}
        initialCategoryId={addingIn}
        onClose={closeEditor}
        onSaved={role => { replaceRole(role); closeEditor() }}
      />

      <CategoryManager
        open={panel === 'categories'}
        userId={userId}
        categories={roleCategories}
        roleCounts={roleCounts}
        onClose={() => onPanel(null)}
        onChange={onCategoriesChange}
      />

      <Dialog open={!!deleting} onOpenChange={o => { if (!o && !busy) setDeleting(null) }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{tr('Delete {name}?', { name: deleting ? tr(deleting.name) : '' })}</DialogTitle>
            <DialogDescription>
              {tr('Its goals are kept, with no role. Its weekly big rocks are deleted. To keep everything, archive the role instead.')}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDeleting(null)} disabled={busy}>{tr('Cancel')}</Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={busy}>{busy ? tr('Deleting…') : tr('Delete')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// A list that takes the place of the tiles, with a way back
function SubPage({ title, text, help, onBack, children }: { title: string; text?: string; help?: HelpTopic; onBack: () => void; children: ReactNode }) {
  const { tr } = useTranslation()
  // Opened from the foot of the tiles, so bring the top of the list into view
  useEffect(() => { window.scrollTo({ top: 0 }) }, [])
  return (
    <section>
      <button onClick={onBack} className="-ml-1.5 flex h-10 items-center gap-0.5 text-sm font-semibold text-violet-700 dark:text-violet-300">
        <ChevronLeft className="h-5 w-5" />{tr('Roles')}
      </button>
      <h2 className="mt-1 flex items-center gap-1 text-xl font-bold tracking-tight">{title}{help && <HelpTip topic={help} align="left" className="-my-1" />}</h2>
      {text && <p className="text-sm text-muted-foreground">{text}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

function QuietLine({ text, action, onClick }: { text: string; action: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex min-h-11 w-full items-center lg:max-w-[calc(50%-1.25rem)] gap-2 text-left text-sm">
      <span className="min-w-0 flex-1 text-muted-foreground">{text}</span>
      <span className="flex shrink-0 items-center font-semibold text-violet-700 dark:text-violet-300">{action}<ChevronRight className="h-4 w-4" /></span>
    </button>
  )
}

// The "+" and "⋯" of the Roles tab, shown in the page header
export function RolesHeaderActions({ archivedCount, onPanel }: { archivedCount: number; onPanel: (panel: RolePanel) => void }) {
  const { tr } = useTranslation()
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <button onClick={() => onPanel('new')} aria-label={tr('New role')} className="grid h-10 w-10 place-items-center rounded-full bg-muted/60 hover:bg-muted"><Plus className="h-5 w-5" /></button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button aria-label={tr('More options')} className="grid h-10 w-10 place-items-center rounded-full bg-muted/60 hover:bg-muted"><MoreHorizontal className="h-5 w-5" /></button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => onPanel('categories')}><Layers className="mr-2 h-4 w-4" />{' '}{tr('Manage categories')}</DropdownMenuItem>
          {archivedCount > 0 && <DropdownMenuItem onClick={() => onPanel('archived')}><Archive className="mr-2 h-4 w-4" />{' '}{tr('Archived roles')}</DropdownMenuItem>}
          <DropdownMenuItem onClick={() => onPanel('visions')}><Mountain className="mr-2 h-4 w-4" />{' '}{tr('Older visions')}</DropdownMenuItem>
          <DropdownMenuItem onClick={() => onPanel('about')}><BookOpen className="mr-2 h-4 w-4" />{' '}{tr('About roles')}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

function RoleSelect({ label, roles, onPick, wide }: { label: string; roles: Role[]; onPick: (roleId: string) => void; wide?: boolean }) {
  const { tr } = useTranslation()
  return (
    <select
      value=""
      aria-label={tr(label)}
      onChange={e => { if (e.target.value) onPick(e.target.value) }}
      className={cn('h-9 shrink-0 rounded-full bg-violet-100 px-3 text-[13px] font-semibold text-violet-700 dark:bg-violet-950 dark:text-violet-300', wide ? 'max-w-[11rem]' : 'max-w-[7.5rem]')}
    >
      <option value="">{tr(label)}…</option>
      {roles.map(r => <option key={r.id} value={r.id}>{r.emoji} {tr(r.name)}</option>)}
    </select>
  )
}
