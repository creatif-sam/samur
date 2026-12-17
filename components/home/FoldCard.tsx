'use client'

import type { ReactNode } from 'react'
import { ChevronDown, ChevronRight, type LucideIcon } from 'lucide-react'

// A quiet card at the foot of Home. With children it opens in place; without, it goes somewhere.
export default function FoldCard({ icon: Icon, title, note, open, onClick, children }: {
  icon: LucideIcon
  title: string
  note: string
  open?: boolean
  onClick: () => void
  children?: ReactNode
}) {
  const Arrow = children ? ChevronDown : ChevronRight
  return (
    <section className="rounded-[28px] bg-white/10">
      <h2>
        <button onClick={onClick} aria-expanded={children ? !!open : undefined} className="flex min-h-[66px] w-full items-center gap-3 px-5 py-2.5 text-left">
          <Icon className="h-6 w-6 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-bold leading-snug">{title}</span>
            <span className="block truncate text-sm font-normal text-violet-200">{note}</span>
          </span>
          <Arrow className={`h-5 w-5 shrink-0 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} aria-hidden />
        </button>
      </h2>
      {/* Kept while closed: its lines say how many things are waiting */}
      {children && <div hidden={!open} className="px-5 pb-2">{children}</div>}
    </section>
  )
}
