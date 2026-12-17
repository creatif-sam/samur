export interface DailyVerse { text: string; ref: string }

// Shown when the verse of the day can't be reached
export const FALLBACK_VERSE: DailyVerse = {
  text: 'Commit thy works unto the LORD, and thy thoughts shall be established.',
  ref: 'Proverbs 16:3',
}

export async function loadDailyVerse(): Promise<DailyVerse> {
  const res = await fetch('https://beta.ourmanna.com/api/v1/get/?format=json&order=daily')
  const d = (await res.json())?.verse?.details
  return d?.text ? { text: String(d.text).trim(), ref: String(d.reference ?? '') } : FALLBACK_VERSE
}
