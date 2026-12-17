'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { Check, ChevronRight, type LucideIcon } from 'lucide-react'

// One line of Home's "Don't forget" list: opens a page (href) or a sheet (onClick).
// With neither, it only informs.
export default function HomeRow({ icon: Icon, title, note, late, done, href, onClick }: {
  icon: LucideIcon
  title: string
  note?: ReactNode
  late?: boolean
  done?: boolean
  href?: string
  onClick?: () => void
}) {
  const body = (
    <>
      <span className="w-12 shrink-0"><Icon className={`h-[22px] w-[22px] ${late ? 'text-red-600 dark:text-red-400' : 'text-indigo-700 dark:text-indigo-300'}`} aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-medium">{title}</span>
        {note && <span className={`block truncate text-sm ${late ? 'text-red-600 dark:text-red-400' : 'text-slate-600 dark:text-slate-400'}`}>{note}</span>}
      </span>
      {done
        ? <Check className="h-5 w-5 shrink-0 text-indigo-700 dark:text-indigo-300" strokeWidth={2.5} aria-hidden />
        : (href || onClick) && <ChevronRight className="h-[18px] w-[18px] shrink-0 text-slate-500" aria-hidden />}
    </>
  )
  const look = 'flex min-h-[58px] w-full items-center border-t border-slate-200 py-2 text-left dark:border-white/10'
  if (href) return <Link href={href} className={look}>{body}</Link>
  if (onClick) return <button onClick={onClick} className={look}>{body}</button>
  return <div className={look}>{body}</div>
}
