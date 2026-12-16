import type { PlannerTask, Step } from './tasks'

// The small tasks under a planner event ("Print the handouts" under "Prepare the workshop").
// They belong to one day: a one-off event holds its own list, and a repeating event holds
// one list per date, so next week's gym starts empty.

export const stepsOn = (task: PlannerTask, day: string): Step[] =>
  (task.recurring ? task.steps_by_day?.[day] : task.steps) ?? []

export function withSteps(task: PlannerTask, day: string, steps: Step[]): PlannerTask {
  if (!task.recurring) return { ...task, steps: steps.length ? steps : undefined, steps_by_day: undefined }
  const byDay = { ...task.steps_by_day, [day]: steps }
  if (!steps.length) delete byDay[day]
  return { ...task, steps: undefined, steps_by_day: Object.keys(byDay).length ? byDay : undefined }
}

// An edited or moved copy of `from` keeps its tasks: every day's when both repeat, else that day's
export const carrySteps = (next: PlannerTask, from: PlannerTask, day: string): PlannerTask =>
  next.recurring && from.recurring
    ? { ...next, steps: undefined, steps_by_day: from.steps_by_day }
    : withSteps({ ...next, steps_by_day: undefined }, day, stepsOn(from, day))

export const newStep = (text: string): Step => ({ id: Math.random().toString(36).slice(2, 10), text: text.trim(), done: false })

export const stepCount = (steps: Step[]) => ({ n: steps.length, done: steps.filter(s => s.done).length })

// What can be done to a list. Each is a function of the stored list, so a change made on
// another device in the meantime is kept.
export type StepChange = (steps: Step[]) => Step[]
export const addStep = (step: Step, at?: number): StepChange => steps =>
  steps.some(s => s.id === step.id) ? steps : [...steps.slice(0, at ?? steps.length), step, ...steps.slice(at ?? steps.length)]
export const setStepDone = (id: string, done: boolean): StepChange => steps => steps.map(s => (s.id === id ? { ...s, done } : s))
export const removeStep = (id: string): StepChange => steps => steps.filter(s => s.id !== id)
