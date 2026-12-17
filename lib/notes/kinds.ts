import { appLanguage } from '@/lib/i18n'
import type { Notebook } from '@/components/note/types'

// Where a note comes from: written by hand, or filed by the app into one of its own notebooks

export type NoteKind = 'mine' | 'bible' | 'journal' | 'prayer' | 'reading'

// Both languages here: “Reading” and “Mine” already mean something else in the dictionary
export const NOTE_KINDS: { id: NoteKind; en: string; fr: string }[] = [
  { id: 'mine', en: 'Mine', fr: 'Mes notes' },
  { id: 'bible', en: 'Bible', fr: 'Bible' },
  { id: 'journal', en: 'Journal', fr: 'Journal' },
  { id: 'prayer', en: 'Prayer', fr: 'Prière' },
  { id: 'reading', en: 'Reading', fr: 'Lecture' },
]

export const kindLabel = (k: { en: string; fr: string }) => (appLanguage() === 'fr' ? k.fr : k.en)

const KEYS: Record<string, NoteKind> = { bible_notes: 'bible', daily_journal: 'journal', prayer_inspirations: 'prayer', prayer_diary: 'prayer', reading_logs: 'reading' }
// Notebooks made before they had a key are known by the title the app gave them
const TITLES: Record<string, NoteKind> = { 'bible notes': 'bible', 'daily journaling': 'journal', 'prayer inspirations': 'prayer', 'prayer diary': 'prayer', 'reading logs': 'reading' }

export const noteKind = (nb: Pick<Notebook, 'title' | 'system_key'>): NoteKind =>
  (nb.system_key ? KEYS[nb.system_key] : TITLES[nb.title.trim().toLowerCase()]) ?? 'mine'

// The kinds that have at least one note, in order
export function kindsInUse(notebooks: Notebook[]) {
  const used = new Set(notebooks.filter(nb => nb.sections?.some(s => s.pages?.length)).map(noteKind))
  return NOTE_KINDS.filter(k => used.has(k.id))
}
