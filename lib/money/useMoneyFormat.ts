'use client'

import { appLocale } from '@/lib/i18n'
import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { currencies } from '@/lib/currencies'
import { formatMoney } from '@/lib/money/format'

const DEFAULT_SYMBOL = '₵'

// Formats amounts with the currency chosen on the profile page.
export function useMoneyFormat() {
  const [symbol, setSymbol] = useState(DEFAULT_SYMBOL)

  useEffect(() => {
    const supabase = createClient()
    const loadSymbol = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data } = await supabase
        .from('user_preferences')
        .select('currency')
        .eq('user_id', user.id)
        .maybeSingle()
      const c = currencies.find(x => x.code === data?.currency)
      if (c) setSymbol(c.symbol)
    }
    void loadSymbol()
  }, [])

  const format = useCallback((amount: number) => formatMoney(amount, symbol, appLocale()), [symbol])

  return { symbol, format }
}
