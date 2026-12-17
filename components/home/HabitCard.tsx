'use client'

import Link from 'next/link'
import { ArrowUpRight, Check, ChevronDown, Flame, type LucideIcon } from 'lucide-react'
import { useTranslation } from '@/contexts/TranslationContext'
import type { Scene } from '@/lib/home/plan'

// One habit of the day: a strip of its picture, opened to say what to do and go there
export default function HabitCard({ icon: Icon, name, scene, streak, done, open, onToggle, title, chips, href, go }: {
  icon: LucideIcon
  name: string
  scene: Scene
  streak: number | null // null until it is read
  done: boolean
  open: boolean
  onToggle: () => void
  title: string
  chips: string[]
  href: string
  go: string // what the arrow opens, for screen readers
}) {
  const { tr } = useTranslation()
  return (
    <section className="relative overflow-hidden rounded-[28px]" style={{ backgroundColor: scene.base, color: scene.ink }}>
      <svg aria-hidden width="358" height="300" viewBox="0 0 358 300" className="absolute top-0 max-w-none" style={{ left: 'max(0px, calc(100% - 358px))' }}>
        {scene.shapes.map((s, i) => s.circle
          ? <circle key={i} cx={s.circle[0]} cy={s.circle[1]} r={s.circle[2]} fill={s.fill} />
          : <path key={i} d={s.d} fill={s.fill ?? 'none'} stroke={s.stroke} strokeWidth={s.stroke ? 3 : undefined} strokeLinecap="round" />)}
      </svg>
      <h2 className="relative">
        <button onClick={onToggle} aria-expanded={open} className="flex min-h-[66px] w-full items-center gap-3 px-5 text-left">
          {done
            ? <span className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-[9px]" style={{ backgroundColor: scene.ink, color: scene.base }}><Check className="h-4 w-4" strokeWidth={3} aria-hidden /></span>
            : <Icon className="h-6 w-6 shrink-0" aria-hidden />}
          <span className="text-lg font-bold">{name}</span>
          <span className="flex flex-1 items-center gap-[3px] text-[15px] font-semibold tabular-nums">
            {!!streak && <><Flame className="h-[15px] w-[15px]" strokeWidth={2.4} aria-hidden /><span aria-hidden>{streak}</span><span className="sr-only">{tr('{n}-day streak', { n: streak })}</span></>}
          </span>
          {done && <span className="rounded-full px-2.5 py-1 text-sm font-bold" style={{ backgroundColor: scene.chip }}>{tr('Done')}</span>}
          <span className="-mr-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ backgroundColor: scene.chip }}>
            <ChevronDown className={`h-5 w-5 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} aria-hidden />
          </span>
        </button>
      </h2>
      {open && (
        <div className="relative flex min-h-[164px] items-end gap-3 px-5 pb-5 animate-in fade-in duration-200 motion-reduce:animate-none">
          <div className="min-w-0 flex-1">
            <p className="line-clamp-3 max-w-[230px] break-words text-2xl font-bold leading-tight tracking-tight sm:max-w-xs">{title}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {chips.map(c => <span key={c} className="rounded-full px-3 py-1.5 text-sm font-semibold backdrop-blur-sm" style={{ backgroundColor: scene.chip }}>{c}</span>)}
            </div>
          </div>
          <Link href={href} aria-label={go} className="grid h-14 w-14 shrink-0 place-items-center rounded-[19px] bg-white text-[#4c1d95] transition active:scale-95">
            <ArrowUpRight className="h-6 w-6" />
          </Link>
        </div>
      )}
    </section>
  )
}
