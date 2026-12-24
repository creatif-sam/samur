'use client'

import { useEffect, useState } from 'react'
import { CalendarDays, Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useTranslation } from '@/contexts/TranslationContext'
import { knownApp } from '@/lib/mcp/apps'

type State =
  | { step: 'loading' | 'leaving' | 'expired' | 'unknown' }
  | { step: 'ask'; id: string; app: string; own: boolean; email: string }

// "Connect Claude to your planner?": shown when an AI app asks for the calendar and Money (app/api/mcp).
// `seed` is only for previewing the screen.
export default function ConnectApp({ seed }: { seed?: State }) {
  const { tr } = useTranslation()
  const [state, setState] = useState<State>(seed ?? { step: 'loading' })
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (seed) return
    const supabase = createClient()
    void (async () => {
      const id = new URLSearchParams(window.location.search).get('authorization_id')
      if (!id) return setState({ step: 'expired' })
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        window.location.replace(`/auth/login?next=${encodeURIComponent(`/oauth/consent?authorization_id=${encodeURIComponent(id)}`)}`)
        return
      }
      const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(id)
      if (error || !data) return setState({ step: 'expired' })
      // Approved before: Supabase answers with the way back instead of the question
      if (!('authorization_id' in data)) {
        if (!knownApp(data.redirect_url)) return setState({ step: 'unknown' })
        setState({ step: 'leaving' })
        window.location.replace(data.redirect_url)
        return
      }
      const app = knownApp(data.redirect_uri)
      if (!app) return setState({ step: 'unknown' })
      setState({ step: 'ask', id, app: app.name ?? data.client.name, own: app.name === null, email: user.email ?? '' })
    })()
  }, [seed])

  async function decide(allow: boolean) {
    if (state.step !== 'ask' || seed) return
    setBusy(true)
    setFailed(false)
    const { oauth } = createClient().auth
    // Both send the browser back to the app
    const { error } = allow ? await oauth.approveAuthorization(state.id) : await oauth.denyAuthorization(state.id)
    if (error) {
      setBusy(false)
      setFailed(true)
    } else setState({ step: 'leaving' })
  }

  if (state.step === 'loading' || state.step === 'leaving') {
    return <Loader2 aria-label={tr('Loading…')} className="h-6 w-6 animate-spin text-muted-foreground" />
  }

  if (state.step !== 'ask') {
    return (
      <div className="max-w-sm text-center">
        <h1 className="text-xl font-bold tracking-tight">{state.step === 'unknown' ? tr('This app can\'t be connected') : tr('This request has expired')}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {state.step === 'unknown' ? tr('Mastery doesn\'t recognise where it would send your access, so nothing was shared.') : tr('Go back to the app you came from and connect again.')}
        </p>
      </div>
    )
  }

  return (
    <div className="w-full max-w-sm rounded-[28px] bg-background p-6 shadow-sm">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300"><CalendarDays className="h-6 w-6" /></span>
      <h1 className="mt-4 text-xl font-bold leading-tight tracking-tight">{tr('Connect {app} to your planner?', { app: state.app })}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{state.email}</p>
      <ul className="mt-5 list-disc space-y-1.5 pl-5 text-[15px]">
        <li>{tr('See your planner events, their tasks and your free time')}</li>
        <li>{tr('Add, change and delete events and tasks')}</li>
        <li>{tr('See and manage your money: entries, categories, budgets and debts')}</li>
      </ul>
      <p className="mt-5 text-[13px] leading-relaxed text-muted-foreground">
        {state.own
          ? tr('This app runs on your computer. Only continue if you started this yourself.')
          : tr('What {app} reads is handled under its own privacy policy.', { app: state.app })}{' '}
        {tr('You can disconnect it any time in your profile.')}
      </p>
      {failed && <p role="alert" className="mt-4 text-sm font-semibold text-red-600 dark:text-red-400">{tr('That didn\'t work. Go back to the app and connect again.')}</p>}
      <div className="mt-6 grid grid-cols-2 gap-2.5">
        <button onClick={() => decide(false)} disabled={busy} className="h-12 rounded-full bg-muted text-sm font-semibold disabled:opacity-40">{tr('Cancel')}</button>
        <button onClick={() => decide(true)} disabled={busy} className="flex h-12 items-center justify-center gap-2 rounded-full bg-violet-600 text-sm font-semibold text-white disabled:opacity-40">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}{tr('Connect')}
        </button>
      </div>
    </div>
  )
}
