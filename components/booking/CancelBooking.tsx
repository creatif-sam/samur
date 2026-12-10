'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { translate, type Language } from '@/lib/i18n'

// The guest's cancel button on their booking page; asks once before it cancels
export function CancelBooking({ id, token, lang, bookAgain }: { id: string; token: string; lang: Language; bookAgain: string | null }) {
  const t = (text: string) => translate(lang, text)
  const [state, setState] = useState<'idle' | 'confirm' | 'sending' | 'done'>('idle')
  const [error, setError] = useState('')

  async function cancel() {
    setState('sending')
    setError('')
    try {
      const res = await fetch('/api/book/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, token }),
      })
      if (res.ok) { setState('done'); return }
      setError(res.status === 409 ? t('This time has passed') : t('Could not cancel. Try again in a moment.'))
    } catch {
      setError(t('Could not cancel. Check your connection and try again.'))
    }
    setState('confirm')
  }

  if (state === 'done') {
    return (
      <div className="mt-6">
        <p className="text-sm font-semibold text-emerald-600">{t('Your booking is cancelled. We let them know.')}</p>
        {bookAgain && (
          <a href={bookAgain} className="mt-4 flex h-12 items-center justify-center rounded-2xl bg-violet-600 text-sm font-bold text-white hover:bg-violet-700">
            {t('Book another time')}
          </a>
        )}
      </div>
    )
  }

  return (
    <div className="mt-6 space-y-2.5">
      {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
      {state === 'idle' ? (
        <button type="button" onClick={() => setState('confirm')}
          className="flex h-12 w-full items-center justify-center rounded-2xl border border-border text-sm font-semibold hover:border-red-400 hover:text-red-600">
          {t('Cancel this booking')}
        </button>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{t('Cancel this booking? The time goes back on the calendar.')}</p>
          <button type="button" onClick={cancel} disabled={state === 'sending'}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-red-600 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60">
            {state === 'sending' && <Loader2 className="h-4 w-4 animate-spin" />}{t('Yes, cancel it')}
          </button>
          <button type="button" onClick={() => setState('idle')} disabled={state === 'sending'}
            className="flex h-12 w-full items-center justify-center rounded-2xl text-sm font-semibold text-muted-foreground hover:text-foreground">
            {t('Keep it')}
          </button>
        </>
      )}
    </div>
  )
}
