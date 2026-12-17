import { appLanguage, trNow } from '@/lib/i18n'

export type PartOfDay = 'morning' | 'afternoon' | 'evening'

export const partOfDay = (hour: number): PartOfDay => (hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 17 ? 'afternoon' : 'evening')

export function helloTo(name: string | null | undefined, part: PartOfDay) {
  const first = name?.trim().split(/\s+/)[0] ?? ''
  // French doesn't say Bonjour at night
  const hello = appLanguage() === 'fr' && part === 'evening' ? 'Bonsoir' : trNow('Hello')
  return first ? `${hello}${appLanguage() === 'fr' ? '' : ','} ${first}` : hello
}
