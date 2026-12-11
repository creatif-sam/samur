'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { DebtDirection } from '@/lib/money/debts'

// The Log says what a debt entry is: "Debt payment · Car loan", "Paid back to you"
export type DebtNames = Map<string, { name: string; person: string; direction: DebtDirection }>

export function useDebtNames(): DebtNames {
  const [names, setNames] = useState<DebtNames>(new Map())
  useEffect(() => {
    let live = true
    ;(async () => {
      const supabase = createClient()
      const { data, error } = await supabase.from('debts').select('id, name, person, direction')
      if (!live || error || !data) return // no debts table yet: the generic label is used
      setNames(new Map(data.map(d => [d.id as string, { name: d.name as string, person: (d.person as string) ?? '', direction: d.direction as DebtDirection }])))
    })()
    return () => { live = false }
  }, [])
  return names
}

export function debtEntryLabel(
  e: { title?: string; type: 'income' | 'expense'; debt_id?: string | null },
  names: DebtNames,
  tr: (s: string, v?: Record<string, string | number>) => string,
) {
  const debt = e.debt_id ? names.get(e.debt_id) : undefined
  if (!debt) return e.type === 'expense' ? tr('Towards a debt') : tr('From a debt')
  const kind = debt.direction === 'owe'
    ? (e.type === 'expense' ? tr('Debt payment') : tr('Borrowed'))
    : (e.type === 'income' ? tr('Paid back to you') : tr('Lent'))
  // The debt's name, unless the entry's title already says it
  return e.title?.toLowerCase().includes(debt.name.toLowerCase()) ? kind : `${kind} · ${debt.name}`
}
