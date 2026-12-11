'use client'

import { HelpTip } from '@/components/ui/help-tip'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Plus } from 'lucide-react'
import MoneyLog from './MoneyLog'

import MoneyBudget from './MoneyBudget'
import MoneyCharts from './MoneyCharts'
import MoneyDebts from './MoneyDebts'
import { useTranslation } from '@/contexts/TranslationContext'

type Tab = 'log' | 'charts' | 'budget' | 'debts'

export default function MoneyTabs() {
  const [tab, setTab] = useState<Tab>('log')
  const [open, setOpen] = useState(false)
  const [addingDebt, setAddingDebt] = useState(false)
  const { t, tr } = useTranslation()

  // Opened from a debt reminder: /protected/planner/day?mode=money&tab=debts
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('tab') === 'debts') setTab('debts')
  }, [])

  return (
    <div className="relative pb-24">
      {/* MONEY SUB TABS */}
      <div className="mb-4 flex items-center gap-1">
      <div className="flex min-w-0 flex-1 gap-1 rounded-xl bg-muted p-1">
        <TabButton active={tab === 'log'} onClick={() => setTab('log')}>
          {t.money.log}
        </TabButton>
        <TabButton active={tab === 'charts'} onClick={() => setTab('charts')}>
          {t.money.charts}
        </TabButton>
        <TabButton active={tab === 'budget'} onClick={() => setTab('budget')}>
          {t.money.budget}
        </TabButton>
        <TabButton active={tab === 'debts'} onClick={() => setTab('debts')}>
          {tr('Debts')}
        </TabButton>
      </div>
      <HelpTip topic="planner.money" />
      </div>

      {/* CONTENT */}
      {tab === 'log' && <MoneyLog open={open} setOpen={setOpen} />}
      {tab === 'charts' && <MoneyCharts />}
      {tab === 'budget' && <MoneyBudget />}
      {tab === 'debts' && <MoneyDebts adding={addingDebt} setAdding={setAddingDebt} />}

      {/* FLOATING PLUS: a new entry, or a new debt */}
      {(tab === 'log' || tab === 'debts') && (
        <Button
          onClick={() => (tab === 'log' ? setOpen(true) : setAddingDebt(true))}
          aria-label={tab === 'log' ? t.money.addEntry : tr('Add a debt')}
          className="fixed bottom-24 right-6 h-14 w-14 rounded-full bg-violet-600 text-white shadow-xl"
        >
          <Plus size={24} />
        </Button>
      )}
    </div>
  )
}

function TabButton({
  children,
  active,
  onClick,
}: {
  children: React.ReactNode
  active: boolean
  onClick: () => void
}) {
  return (
    <Button
      variant="ghost"
      onClick={onClick}
      className={`min-w-0 flex-1 rounded-lg px-1 text-[13px] ${
        active
          ? 'bg-background text-foreground shadow'
          : 'text-muted-foreground'
      }`}
    >
      {children}
    </Button>
  )
}
