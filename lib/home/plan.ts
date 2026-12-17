import { addDays, parseDateKey } from '@/lib/dates'
import { appLocale } from '@/lib/i18n'
import { weekStart } from '@/lib/roles'
import type { HabitKey } from '@/lib/habits'

// The daily plan on Home: the five habits in order, the week they make, and the picture on each card

export const HABIT_ORDER: HabitKey[] = ['prayer', 'bible', 'meditation', 'verse', 'reading']

export interface PlanDay {
  key: string
  name: string // Su, Mo… (di, lu… in French)
  date: number
  done: number | null // habits done, out of five; nothing yet for the days to come
  today: boolean
}

// This week, Sunday to Saturday as in Compass
export function planWeek(habits: Record<HabitKey, Set<string>> | null, today: string): PlanDay[] {
  const start = weekStart(today)
  return Array.from({ length: 7 }, (_, i) => {
    const key = addDays(start, i)
    const date = parseDateKey(key)
    return {
      key,
      name: date.toLocaleDateString(appLocale(), { weekday: 'short' }).slice(0, 2),
      date: date.getDate(),
      done: key > today ? null : habits ? HABIT_ORDER.filter(k => habits[k].has(key)).length : 0,
      today: key === today,
    }
  })
}

// ── The pictures ──
// Drawn 358 wide and 300 high. A closed card shows the top of it. A wider card has it on its right,
// as the left edge is the plain base colour; a narrower one cuts off its right.

export type Shape = { fill?: string; d?: string; circle?: [x: number, y: number, r: number]; stroke?: string }
export interface Scene { base: string; ink: string; chip: string; shapes: Shape[] }

const LIGHT = { ink: '#2e1065', chip: 'rgba(255,255,255,0.65)' }
const DARK = { ink: '#ffffff', chip: 'rgba(15,10,50,0.62)' }

export const SCENES: Record<HabitKey, Scene> = {
  prayer: {
    base: '#ddd6fe', ...LIGHT,
    shapes: [
      { fill: '#c4b5fd', circle: [236, 2, 64] },
      { fill: '#ffe3a3', circle: [330, 30, 78] },
      { fill: '#fff3cf', circle: [346, 34, 42] },
      { fill: '#b9a7fb', d: 'M150 300c10-70 60-96 110-100s70-18 98-34v134z' },
    ],
  },
  bible: {
    base: '#ffdfb8', ...LIGHT,
    shapes: [
      { fill: '#ffc98a', circle: [214, 44, 46] },
      { fill: '#f7962f', circle: [214, 44, 28] },
      { fill: '#f3a97a', d: 'M120 78c50-26 130-22 238-40v262H180c-10-90-70-150-60-222z' },
      { fill: '#7a5cc9', d: 'M190 150c50-24 110-20 168-34v184H220c-6-60-44-100-30-150z' },
      { fill: '#3b2f96', d: 'M236 206c40-16 80-14 122-24v118H250c-2-40-26-60-14-94z' },
    ],
  },
  meditation: {
    base: '#1e1b5e', ...DARK,
    shapes: [
      { fill: '#ffdfb8', d: 'M120 0h238v110H120z' },
      { fill: '#ffc98a', circle: [262, 46, 25] },
      { fill: '#f7962f', circle: [262, 46, 15] },
      { fill: '#a78bfa', d: 'M160 92c26-34 66-44 98-34s62 6 100 18v24H160z' },
      { fill: '#7a5cc9', d: 'M160 98c60-16 130-12 198-8v12H160z' },
      { fill: '#4338ca', d: 'M110 98h248v202H90z' },
      { fill: '#6366f1', d: 'M180 300c-16-70 4-118 46-132s70-32 132-36v168z' },
      { fill: '#8b9cf9', d: 'M210 300c-10-52 14-96 50-104s58-20 98-20v124z' },
      { fill: '#2b2470', d: 'M262 120c8-12 24-14 34-4 10-6 22 0 24 10-18 6-44 6-58-6z' },
      { stroke: '#ffffff', d: 'M256 126c20 10 50 10 70 2' },
      { fill: '#ddd6fe', d: 'M90 0h142c-6 24-32 32-34 56s20 36 8 62-34 28-26 56 36 38 34 66-20 34-18 60H90z' },
      { fill: '#3b2f96', d: 'M90 0h132c-6 22-34 30-36 56s18 36 6 62-36 28-28 56 34 38 34 66-22 34-20 60H90z' },
      { fill: '#1e1b5e', d: 'M0 0h190c-4 20-28 34-30 58s18 40 8 64-30 32-24 58 26 34 28 60-14 34-12 60H0z' },
    ],
  },
  verse: {
    base: '#312e81', ...DARK,
    shapes: [
      { fill: '#f6e7bd', d: 'M262 12a16 16 0 1 0 14 26 14 14 0 0 1-14-26z' },
      { fill: '#ffffff', circle: [206, 20, 1.8] },
      { fill: '#ffffff', circle: [228, 44, 1.4] },
      { fill: '#ffffff', circle: [300, 14, 1.6] },
      { fill: '#403bb0', d: 'M130 300c-6-120 40-214 110-228s70-18 118-30v258z' },
      { fill: '#4f46e5', d: 'M190 300c0-90 40-170 90-190s50-20 78-28v218z' },
    ],
  },
  reading: {
    base: '#6d28d9', ...DARK,
    shapes: [
      { fill: '#7c3aed', circle: [246, 34, 92] },
      { fill: '#8b5cf6', circle: [246, 34, 58] },
      { fill: '#ffd166', circle: [246, 34, 25] },
      { fill: '#5b21b6', d: 'M150 300c20-70 70-100 120-104s60-12 88-24v128z' },
    ],
  },
}
