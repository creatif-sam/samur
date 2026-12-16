'use client'

import { useRef, useState } from 'react'
import { Check, ChevronDown, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@/contexts/TranslationContext'
import { addStep, newStep, removeStep, setStepDone, stepCount, type StepChange } from '@/lib/planner/steps'
import type { Step } from '@/lib/planner/tasks'

// On the event's card: how many of its tasks are done. Tapping it folds the list out.
export function StepsPill({ steps, open, onToggle }: { steps: Step[]; open: boolean; onToggle: () => void }) {
  const { tr } = useTranslation()
  const { n, done } = stepCount(steps)
  return (
    <button
      type="button"
      onClick={e => { e.stopPropagation(); onToggle() }}
      aria-expanded={open}
      className="-mb-2 -ml-1 flex h-11 items-center px-1"
    >
      <span className="flex h-8 items-center gap-1.5 rounded-full bg-black/25 pl-3.5 pr-2.5 text-[13px] font-semibold tabular-nums text-white">
        {n ? tr('{done} of {n} {n:task|tasks}', { done, n }) : tr('Add tasks')}
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} strokeWidth={2.5} />
      </span>
    </button>
  )
}

// The list under the card: tick, add, remove. `color` is the event's own.
export function StepsList({ title, steps, color, onChange }: { title: string; steps: Step[]; color: string; onChange: (change: StepChange) => void }) {
  const { tr } = useTranslation()
  const [text, setText] = useState('')
  const input = useRef<HTMLInputElement>(null)

  function add() {
    if (!text.trim()) return
    onChange(addStep(newStep(text)))
    setText('')
    input.current?.focus() // ready for the next one
  }

  function remove(step: Step, at: number) {
    onChange(removeStep(step.id))
    toast.success(tr('Task removed'), { action: { label: tr('Undo'), onClick: () => onChange(addStep(step, at)) } })
  }

  return (
    <div className="px-4 pb-4 pt-2">
      {steps.length > 0 && (
        <ul className="mb-1.5">
          {steps.map((step, i) => (
            <li key={step.id} className="flex items-center">
              <button
                type="button"
                role="checkbox"
                aria-checked={step.done}
                onClick={() => onChange(setStepDone(step.id, !step.done))}
                className="flex min-h-11 min-w-0 flex-1 items-center gap-3 py-2 text-left"
              >
                <span
                  className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded-[7px] ${step.done ? '' : 'border-2 border-slate-400 dark:border-slate-500'}`}
                  style={step.done ? { backgroundColor: color } : undefined}
                >
                  {step.done && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />}
                </span>
                <span className={`min-w-0 break-words text-[15px] font-medium leading-snug ${step.done ? 'text-slate-500 line-through dark:text-slate-400' : 'text-slate-900 dark:text-slate-100'}`}>
                  {step.text}
                </span>
              </button>
              <button
                type="button"
                onClick={() => remove(step, i)}
                aria-label={tr('Remove {text}', { text: step.text })}
                className="-mr-3 grid h-11 w-11 shrink-0 place-items-center text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        onSubmit={e => { e.preventDefault(); add() }}
        className="flex h-12 items-center gap-2.5 rounded-xl border border-slate-300 pl-3 pr-1.5 focus-within:border-slate-500 dark:border-slate-600 dark:focus-within:border-slate-400"
      >
        <Plus className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" strokeWidth={2.5} />
        <input
          ref={input}
          value={text}
          onChange={e => setText(e.target.value)}
          autoFocus={steps.length === 0}
          maxLength={200}
          enterKeyHint="done"
          placeholder={tr('Add a task')}
          aria-label={tr('Add a task to {title}', { title })}
          className="min-w-0 flex-1 bg-transparent text-[16px] font-medium text-slate-900 outline-none placeholder:text-slate-500 dark:text-slate-100 dark:placeholder:text-slate-400"
        />
        {text.trim() && (
          <button type="submit" className="h-9 shrink-0 rounded-lg px-3.5 text-[13px] font-bold text-white active:scale-95" style={{ backgroundColor: color }}>
            {tr('Add')}
          </button>
        )}
      </form>
    </div>
  )
}
