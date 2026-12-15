'use client'

import { useTranslation } from '@/contexts/TranslationContext'
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { ICON_GROUPS, iconGroupIndex, sameIcon } from '@/lib/roleIcons'

// Every icon for a role or a category, one area of life at a time.
// It opens on the area your current icon belongs to.
export default function IconPicker({ value, onPick }: { value: string | null; onPick: (icon: string) => void }) {
  const { tr } = useTranslation()
  const [browsing, setBrowsing] = useState<number | null>(null)
  const group = browsing ?? iconGroupIndex(value)
  const icons = ICON_GROUPS[group].icons
  // An older icon that is no longer offered stays in view, so you can keep it
  const unlisted = value && !ICON_GROUPS.some(g => g.icons.some(i => sameIcon(i, value)))

  return (
    <div className="space-y-2">
      <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] sm:flex-wrap">
        {ICON_GROUPS.map((g, i) => (
          <button key={g.label} type="button" onClick={() => setBrowsing(i)} aria-pressed={group === i}
            className={cn('h-8 shrink-0 whitespace-nowrap rounded-full px-3 text-xs font-semibold transition',
              group === i ? 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300' : 'bg-muted/50 text-muted-foreground hover:text-foreground')}>
            {tr(g.label)}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-8 gap-1">
        {(unlisted ? [value, ...icons] : icons).map(icon => (
          <button key={icon} type="button" onClick={() => onPick(icon)} aria-label={tr('Icon {e}', { e: icon })} aria-pressed={sameIcon(icon, value)}
            className={cn('grid h-10 place-items-center rounded-xl text-xl transition',
              sameIcon(icon, value) ? 'bg-violet-100 ring-2 ring-violet-500 dark:bg-violet-950' : 'hover:bg-muted')}>
            {icon}
          </button>
        ))}
      </div>
    </div>
  )
}
