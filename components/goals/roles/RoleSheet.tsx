'use client'

import { useTranslation } from '@/contexts/TranslationContext'
import { useState } from 'react'
import { Archive, ArrowLeft, ArrowRight, MoreHorizontal, Plus, Trash2, X } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { sortGoals } from '@/lib/goals'
import { roleProgress, type Role } from '@/lib/roles'
import { GoalRow, Statement, type RoleGoal } from './RoleParts'

const SHORT_LIST = 5

interface Props {
  role: Role
  goals: RoleGoal[]
  first: boolean
  last: boolean
  onClose: () => void
  onEdit: () => void
  onAddGoal: () => void
  onMove: (dir: -1 | 1) => void
  onArchive: () => void
  onDelete: () => void
}

// One role, opened from its tile: what it is for, its goals, and what you can do with it.
// It rises from the bottom on a phone and sits in the middle on a computer.
export default function RoleSheet({ role, goals, first, last, onClose, onEdit, onAddGoal, onMove, onArchive, onDelete }: Props) {
  const { tr } = useTranslation()
  const [all, setAll] = useState(false)
  const progress = roleProgress(goals)
  const sorted = sortGoals(goals)
  const shown = all ? sorted : sorted.slice(0, SHORT_LIST)
  // Every action leaves the sheet first, so you see its result on the page
  const leave = (then: () => void) => () => { onClose(); then() }

  return (
    <Dialog open onOpenChange={o => { if (!o) onClose() }}>
      <DialogContent
        showCloseButton={false}
        // Focus the sheet itself, not its first button
        onOpenAutoFocus={e => { e.preventDefault(); (e.currentTarget as HTMLElement).focus() }}
        className="bottom-0 left-0 top-auto w-full max-w-none translate-x-0 translate-y-0 gap-5 rounded-b-none rounded-t-[28px] border-x-0 border-b-0 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] max-h-[85dvh] data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[28px] sm:border sm:p-6 [&>*]:min-w-0"
      >
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-2xl" style={{ backgroundColor: `${role.color}22` }} aria-hidden>{role.emoji ?? '🎯'}</span>
          <div className="min-w-0 flex-1">
            <DialogTitle className="line-clamp-2 text-xl font-bold leading-tight tracking-tight">{tr(role.name)}</DialogTitle>
            <DialogDescription className="text-[13px]">
              {progress === null ? tr('No goals yet') : tr('{n} {n:goal|goals}, {progress}% on average', { n: goals.length, progress })}
            </DialogDescription>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button aria-label={tr('{name} options', { name: tr(role.name) })} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted"><MoreHorizontal className="h-5 w-5" /></button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {!first && <DropdownMenuItem onClick={leave(() => onMove(-1))}><ArrowLeft className="mr-2 h-4 w-4" />{' '}{tr('Move left')}</DropdownMenuItem>}
              {!last && <DropdownMenuItem onClick={leave(() => onMove(1))}><ArrowRight className="mr-2 h-4 w-4" />{' '}{tr('Move right')}</DropdownMenuItem>}
              <DropdownMenuItem onClick={leave(onArchive)}><Archive className="mr-2 h-4 w-4" />{' '}{tr('Archive')}</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={leave(onDelete)} className="text-red-600 focus:text-red-600"><Trash2 className="mr-2 h-4 w-4" />{' '}{tr('Delete')}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <button onClick={onClose} aria-label={tr('Close')} className="-ml-2 grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted"><X className="h-5 w-5" /></button>
        </div>

        {role.mission || role.vision ? (
          <div className="space-y-3">
            {role.mission && <Statement label={tr('Mission')} text={role.mission} />}
            {role.vision && <Statement label={tr('Vision')} text={role.vision} />}
          </div>
        ) : (
          <button onClick={leave(onEdit)} className="text-left text-sm font-semibold text-violet-700 dark:text-violet-300">
            {tr('+ Write the mission and vision for this role')}
          </button>
        )}

        {sorted.length > 0 && (
          <div>
            <ul>{shown.map(g => <li key={g.id}><GoalRow goal={g} /></li>)}</ul>
            {sorted.length > SHORT_LIST && (
              <button onClick={() => setAll(a => !a)} className="mt-1 h-9 text-sm font-semibold text-muted-foreground hover:text-foreground">
                {all ? tr('Show less') : tr('Show all ({goalsCount})', { goalsCount: goals.length })}
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button onClick={leave(onAddGoal)} className="flex h-12 items-center justify-center gap-1.5 rounded-full bg-violet-100 px-2 text-sm font-semibold text-violet-700 hover:bg-violet-200/70 dark:bg-violet-950 dark:text-violet-300">
            <Plus className="h-4 w-4 shrink-0" />{' '}{tr('Add a goal')}
          </button>
          <button onClick={leave(onEdit)} className="h-12 rounded-full bg-muted px-2 text-sm font-semibold hover:bg-muted/70">{tr('Edit role')}</button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
