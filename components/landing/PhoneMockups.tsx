'use client';

import { motion, useReducedMotion } from 'framer-motion';
import {
  BatteryFull,
  BookOpen,
  Calendar,
  Check,
  Compass,
  Flame,
  HeartHandshake,
  Home,
  NotebookPen,
  Signal,
  Users,
  Wifi,
} from 'lucide-react';
import type { TranslationKey } from '@/lib/translations';

// The phones in the home page hero: an iPhone and an Android phone showing example
// screens from the app (partnership streaks, today's plan, the planner and the
// weekly budget), with two cards floating beside them. Drawn in code, not
// screenshots, so they stay sharp at any size and follow the visitor's language.
// The screens stay light in dark mode, like a real screenshot would.

type Mock = TranslationKey['mock'];

// The whole scene is laid out at 600 × 620 and scaled down on smaller screens
const STAGE = 'absolute left-1/2 top-0 h-[620px] w-[600px] -translate-x-1/2 origin-top scale-[0.58] sm:scale-[0.85] lg:scale-[0.75] xl:scale-[0.9] 2xl:scale-100';

// The last 14 days for each person: true = kept the habit that day
const samuelDays = [true, true, true, true, true, true, true, true, true, true, true, true, true, true];
const urbrightDays = [true, true, true, true, true, true, false, true, true, true, true, true, true, true];

function Avatar({ letter, tone, size = 'h-7 w-7 text-[11px]' }: { letter: string; tone: 'violet' | 'amber'; size?: string }) {
  const colours = tone === 'violet' ? 'from-violet-500 to-indigo-600' : 'from-amber-400 to-rose-500';
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-bold text-white ring-2 ring-white ${colours} ${size}`}>
      {letter}
    </span>
  );
}

function StreakTile({ name, tag, letter, tone, days, streak, m }: {
  name: string; tag?: string; letter: string; tone: 'violet' | 'amber'; days: boolean[]; streak: number; m: Mock;
}) {
  return (
    <div className="rounded-2xl bg-neutral-100/80 p-2.5">
      <div className="flex items-center gap-1.5">
        <Avatar letter={letter} tone={tone} size="h-6 w-6 text-[10px]" />
        <div className="min-w-0 leading-tight">
          <p className="truncate text-[11px] font-semibold">{name}</p>
          {tag && <p className="text-[7px] font-bold uppercase text-neutral-500">{tag}</p>}
        </div>
      </div>
      <div className="mt-2 flex items-center gap-1">
        <Flame className="h-4 w-4 fill-orange-400 text-orange-500" />
        <span className="text-[13px] font-black">{m.days.replace('{n}', String(streak))}</span>
      </div>
      <p className="text-[7px] font-bold uppercase tracking-wide text-neutral-500">{m.currentStreak}</p>
      <div className="mt-1.5 flex gap-[2px]">
        {days.map((kept, i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full ${kept ? (tone === 'violet' ? 'bg-violet-500' : 'bg-amber-400') : 'bg-neutral-300'}`} />
        ))}
      </div>
    </div>
  );
}

// iPhone: good morning, the partnership streaks and today's plan
function IPhone({ m }: { m: Mock }) {
  const times = ['06:00', '07:30', '09:00', '18:00'];
  return (
    <div className="relative h-[580px] w-[280px] rounded-[3rem] bg-neutral-900 p-[10px] shadow-[0_40px_80px_-20px_rgba(76,29,149,0.45)] ring-1 ring-black/40">
      {/* Side buttons */}
      <span className="absolute -left-[3px] top-[110px] h-8 w-[3px] rounded-l bg-neutral-800" />
      <span className="absolute -left-[3px] top-[160px] h-14 w-[3px] rounded-l bg-neutral-800" />
      <span className="absolute -right-[3px] top-[140px] h-20 w-[3px] rounded-r bg-neutral-800" />

      <div className="relative h-full w-full overflow-hidden rounded-[2.4rem] bg-[#F7F5FB] text-neutral-900">
        {/* Status bar and Dynamic Island */}
        <div className="flex h-11 items-center justify-between px-6 pt-1 text-[12px] font-semibold">
          <span>9:41</span>
          <span className="flex items-center gap-1">
            <Signal className="h-3 w-3" /><Wifi className="h-3 w-3" /><BatteryFull className="h-3.5 w-3.5" />
          </span>
        </div>
        <span className="absolute left-1/2 top-2.5 h-[25px] w-[86px] -translate-x-1/2 rounded-full bg-black" />

        <div className="space-y-2.5 px-3.5 pt-1">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">{m.weekday}</p>
              <p className="text-[17px] font-black tracking-tight">{m.greeting}</p>
            </div>
            <Avatar letter="S" tone="violet" size="h-8 w-8 text-[12px]" />
          </div>

          {/* Partnership streaks */}
          <div className="rounded-[20px] bg-white p-2.5 shadow-sm ring-1 ring-black/5">
            <p className="mb-2 flex items-center gap-1.5 text-[8px] font-bold uppercase tracking-wider text-neutral-500">
              <Users className="h-3 w-3" />{m.partnershipStreaks}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <StreakTile name="Samuel" tag={m.you} letter="S" tone="violet" days={samuelDays} streak={47} m={m} />
              <StreakTile name="Urbright" letter="U" tone="amber" days={urbrightDays} streak={45} m={m} />
            </div>
            <p className="mt-2 flex items-center gap-1.5 rounded-xl bg-violet-50 px-2 py-1.5 text-[9px] font-semibold text-violet-700">
              <HeartHandshake className="h-3 w-3 shrink-0" />{m.prayedTogether}
            </p>
          </div>

          {/* Today */}
          <div className="rounded-[20px] bg-white p-3 shadow-sm ring-1 ring-black/5">
            <div className="flex items-baseline justify-between">
              <p className="text-[13px] font-black">{m.today}</p>
              <p className="text-[9px] font-semibold text-neutral-500">{m.nextUp}</p>
            </div>
            <ul className="mt-2 space-y-1.5">
              {m.tasks.map((task, i) => {
                const done = i < 2;
                return (
                  <li key={task} className={`flex items-center gap-2 rounded-xl px-1.5 py-1 ${i === 2 ? 'bg-emerald-50' : ''}`}>
                    <span className="w-8 text-[9px] font-semibold tabular-nums text-neutral-500">{times[i]}</span>
                    <span className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full ${done ? 'bg-violet-600' : 'border border-neutral-300'}`}>
                      {done && <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />}
                    </span>
                    <span className={`flex-1 truncate text-[10.5px] font-medium ${done ? 'text-neutral-400 line-through' : ''}`}>{task}</span>
                    {i === 2 && <span className="text-[7px] font-black uppercase text-emerald-600">{m.now}</span>}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* Bottom navigation, as in the app */}
        <div className="absolute inset-x-0 bottom-0 border-t border-black/5 bg-white/95 pb-5 pt-2.5">
          <div className="flex justify-around text-neutral-400">
            <Home className="h-[18px] w-[18px] text-violet-600" />
            <Compass className="h-[18px] w-[18px]" />
            <NotebookPen className="h-[18px] w-[18px]" />
            <BookOpen className="h-[18px] w-[18px]" />
            <Calendar className="h-[18px] w-[18px]" />
            <Flame className="h-[18px] w-[18px]" />
          </div>
          <span className="absolute bottom-1.5 left-1/2 h-1 w-24 -translate-x-1/2 rounded-full bg-neutral-900" />
        </div>
      </div>
    </div>
  );
}

// Android: the day in the planner and the weekly budget
function AndroidPhone({ m }: { m: Mock }) {
  const blocks = [
    { time: '06:00', range: '06:00 – 06:30', colour: 'bg-violet-100 border-violet-500 text-violet-900', height: 'h-9' },
    { time: '08:30', range: '08:30 – 09:00', colour: 'bg-sky-100 border-sky-500 text-sky-900', height: 'h-9' },
    { time: '09:00', range: '09:00 – 12:00', colour: 'bg-emerald-100 border-emerald-500 text-emerald-900', height: 'h-[68px]' },
    { time: '12:30', range: '12:30 – 13:30', colour: 'bg-amber-100 border-amber-500 text-amber-900', height: 'h-10' },
    { time: '17:00', range: '17:00 – 17:30', colour: 'bg-rose-100 border-rose-500 text-rose-900', height: 'h-9' },
  ];
  return (
    <div className="relative h-[520px] w-[250px] rounded-[2.2rem] bg-neutral-800 p-[8px] shadow-[0_30px_60px_-20px_rgba(15,23,42,0.5)] ring-1 ring-black/40">
      <span className="absolute -right-[3px] top-[120px] h-16 w-[3px] rounded-r bg-neutral-700" />
      <div className="relative h-full w-full overflow-hidden rounded-[1.8rem] bg-white text-neutral-900">
        {/* Status bar and camera */}
        <div className="flex h-7 items-center justify-between px-4 text-[10px] font-medium">
          <span>9:41</span>
          <span className="flex items-center gap-1">
            <Wifi className="h-3 w-3" /><Signal className="h-3 w-3" /><BatteryFull className="h-3.5 w-3.5" />
          </span>
        </div>
        <span className="absolute left-1/2 top-2 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-neutral-900" />

        <div className="px-3">
          <p className="text-[16px] font-black tracking-tight">{m.planner}</p>
          {/* The week */}
          <div className="mt-2 grid grid-cols-7 gap-1 text-center">
            {m.weekLetters.map((letter, i) => (
              <div key={i} className={`rounded-xl py-1 ${i === 6 ? 'bg-violet-600 text-white' : 'text-neutral-500'}`}>
                <p className="text-[8px] font-bold">{letter}</p>
                <p className="text-[11px] font-black">{7 + i}</p>
              </div>
            ))}
          </div>

          {/* The day */}
          <div className="mt-3 space-y-1.5">
            {blocks.map((block, i) => (
              <div key={block.time} className="flex gap-2">
                <span className="w-7 pt-0.5 text-[8px] font-semibold tabular-nums text-neutral-400">{block.time}</span>
                <div className={`flex-1 rounded-lg border-l-[3px] px-2 py-1 ${block.colour} ${block.height}`}>
                  <p className="truncate text-[10px] font-bold">{m.blocks[i]}</p>
                  <p className="text-[8px] opacity-70">{block.range}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Weekly budget */}
          <div className="mt-3 rounded-2xl bg-neutral-100 p-2.5">
            <div className="flex items-baseline justify-between">
              <p className="text-[10px] font-bold">{m.budget}</p>
              <p className="text-[8px] font-semibold text-emerald-700">{m.budgetUsed}</p>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full bg-neutral-200">
              <div className="h-full w-[68%] rounded-full bg-emerald-500" />
            </div>
          </div>
        </div>

        {/* Gesture bar */}
        <span className="absolute bottom-2 left-1/2 h-1 w-20 -translate-x-1/2 rounded-full bg-neutral-800/70" />
      </div>
    </div>
  );
}

export function PhoneMockups({ m }: { m: Mock }) {
  const still = useReducedMotion();
  const float = (delay: number) => (still ? {} : {
    animate: { y: [0, -8, 0] },
    transition: { duration: 6, repeat: Infinity, ease: 'easeInOut' as const, delay },
  });

  return (
    <div className="relative mx-auto h-[370px] w-full max-w-[600px] sm:h-[530px] lg:h-[470px] xl:h-[560px] 2xl:h-[620px]" aria-hidden>
      <div className={STAGE}>
        {/* Glow behind the phones */}
        <div className="absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet-500/25 blur-[90px] dark:bg-violet-500/30" />

        <motion.div
          initial={{ opacity: 0, x: -30, rotate: -10 }}
          animate={{ opacity: 1, x: 0, rotate: -7 }}
          transition={{ duration: 0.8, ease: 'easeOut', delay: 0.15 }}
          className="absolute left-[40px] top-[70px]"
        >
          <AndroidPhone m={m} />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0, rotate: 3 }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
          className="absolute right-[60px] top-[10px] z-10"
        >
          <IPhone m={m} />
        </motion.div>

        {/* A push notification from the partner */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.6 }}
          className="absolute left-0 top-[24px] z-20"
        >
          <motion.div {...float(0)} className="flex w-[262px] gap-2.5 rounded-2xl bg-white/95 p-3 text-neutral-900 shadow-xl ring-1 ring-black/5 backdrop-blur">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon-192.png" alt="" className="h-9 w-9 shrink-0 rounded-[10px]" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between text-[9px] font-semibold uppercase tracking-wide text-neutral-500">
                <span>Mastery</span><span className="normal-case">{m.justNow}</span>
              </div>
              <p className="mt-0.5 text-[12px] font-bold">{m.notifTitle}</p>
              <p className="flex items-center gap-1 text-[11px] text-neutral-600">
                <Flame className="h-3 w-3 fill-orange-400 text-orange-500" />{m.notifBody}
              </p>
            </div>
          </motion.div>
        </motion.div>

        {/* The week in review */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.8 }}
          className="absolute bottom-[56px] right-0 z-20"
        >
          <motion.div {...float(1.5)} className="flex w-[210px] items-center gap-3 rounded-2xl bg-white/95 p-3.5 text-neutral-900 shadow-xl ring-1 ring-black/5 backdrop-blur">
            <svg viewBox="0 0 36 36" className="h-11 w-11 shrink-0 -rotate-90">
              <circle cx="18" cy="18" r="15" fill="none" stroke="#EDE9FE" strokeWidth="4" />
              <circle cx="18" cy="18" r="15" fill="none" stroke="#7C3AED" strokeWidth="4" strokeLinecap="round"
                strokeDasharray={`${0.86 * 2 * Math.PI * 15} ${2 * Math.PI * 15}`} />
            </svg>
            <div>
              <p className="text-[12px] font-bold">{m.reviewTitle}</p>
              <p className="text-[11px] text-neutral-600">{m.reviewBody}</p>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
}
