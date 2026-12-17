import { appLanguage, trNow } from '@/lib/i18n'
import type { HabitKey } from '@/lib/habits'

// The greeting at the top of Home: who, what is next, and a small sky that follows the hour

export type PartOfDay = 'morning' | 'afternoon' | 'evening'

export const partOfDay = (hour: number): PartOfDay => (hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 17 ? 'afternoon' : 'evening')

// The habits in the order they are shown on Home, and drawn around the sky
export const HABIT_ORDER: HabitKey[] = ['prayer', 'bible', 'meditation', 'verse', 'reading']

const NEXT: Record<HabitKey, string> = {
  prayer: 'Next, pray.',
  bible: 'Next, read your Bible.',
  meditation: 'Next, meditate.',
  verse: 'Next, your memory verse.',
  reading: 'Next, read your book.',
}

export function helloTo(name: string | null | undefined, part: PartOfDay) {
  const first = name?.trim().split(/\s+/)[0] ?? ''
  // French doesn't say Bonjour at night
  const hello = appLanguage() === 'fr' && part === 'evening' ? 'Bonsoir' : trNow('Hello')
  return first ? `${hello}${appLanguage() === 'fr' ? '' : ','} ${first}` : hello
}

// "2 done, 3 to go. Next, meditate."
export function dayLine(done: ReadonlySet<HabitKey>) {
  const next = HABIT_ORDER.find(k => !done.has(k))
  if (!next) return trNow('All five done today. Well done!')
  const left = HABIT_ORDER.filter(k => !done.has(k)).length
  return `${done.size ? trNow('{done} done, {left} to go.', { done: HABIT_ORDER.length - left, left }) : trNow('{left} to go today.', { left })} ${trNow(NEXT[next])}`
}

// One arc of the ring per habit, in a 100 by 100 box, starting at the top
export const RING = HABIT_ORDER.map((key, i) => {
  const at = (deg: number) => {
    const a = ((deg - 90) * Math.PI) / 180
    return `${(50 + 46 * Math.cos(a)).toFixed(2)} ${(50 + 46 * Math.sin(a)).toFixed(2)}`
  }
  return { key, d: `M${at(i * 72 + 6)}A46 46 0 0 1 ${at(i * 72 + 66)}` }
})

type Shape = { fill: string; d?: string; circle?: [x: number, y: number, r: number] }

const hills = (far: string, mid: string, near: string): Shape[] => [
  { fill: far, d: 'M0 50C14 42 30 43 42 48s24 3 34-4v32H0z' },
  { fill: mid, d: 'M0 57c18-7 32-1 46 0s22-4 30-6v25H0z' },
  { fill: near, d: 'M0 65c20-5 34 0 48 0s20-3 28-4v15H0z' },
]
const star = (x: number, y: number, r: number): Shape => ({ fill: '#ffffff', circle: [x, y, r] })

// Drawn in a 76 by 76 box and cut to a circle
export const SKY: Record<PartOfDay, { sky: string; shapes: Shape[] }> = {
  morning: {
    sky: '#ffdfb8',
    shapes: [{ fill: '#ffc98a', circle: [46, 37, 18] }, { fill: '#f7962f', circle: [46, 37, 12] }, ...hills('#f3a97a', '#7a5cc9', '#3b2f96')],
  },
  afternoon: {
    sky: '#bfe0ff',
    shapes: [
      { fill: '#ffe9a3', circle: [52, 22, 14] },
      { fill: '#ffc524', circle: [52, 22, 9] },
      { fill: '#ffffff', d: 'M17 38h20a6.5 6.5 0 0 0 0-13 10 10 0 0 0-19-2 7.6 7.6 0 0 0-1 15z' },
      ...hills('#8fc7b0', '#3f8f86', '#1f5f6b'),
    ],
  },
  evening: {
    sky: '#141148',
    shapes: [
      { fill: '#f6e7bd', d: 'M48 13a13 13 0 1 0 11 21 11 11 0 0 1-11-21z' },
      star(20, 20, 1.2), star(29, 34, 1), star(12, 36, 1), star(64, 20, 1.1), star(27, 11, 0.9),
      ...hills('#4a45ad', '#322d86', '#1f1b5c'),
    ],
  },
}
