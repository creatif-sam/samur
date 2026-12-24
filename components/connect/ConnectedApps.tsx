'use client'

import { useEffect, useState } from 'react'
import { Copy } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { useTranslation } from '@/contexts/TranslationContext'
import { appLocale } from '@/lib/i18n'

interface Grant { id: string; name: string; since: string }

// The address to give an AI app so it can use your calendar, and the apps you have connected.
// `seed` is only for previewing it.
export default function ConnectedApps({ seed }: { seed?: Grant[] }) {
  const { tr } = useTranslation()
  const [grants, setGrants] = useState<Grant[] | null>(seed ?? null)
  const [unavailable, setUnavailable] = useState(false)
  const [address, setAddress] = useState('')

  useEffect(() => {
    setAddress(`${window.location.origin}/api/mcp`)
    if (seed) return
    void createClient().auth.oauth.listGrants().then(({ data, error }) => {
      if (error || !data) setUnavailable(true)
      else setGrants(data.map(g => ({ id: g.client.id, name: g.client.name, since: g.granted_at })))
    })
  }, [seed])

  async function copy() {
    try {
      await navigator.clipboard.writeText(address)
      toast.success(tr('Link copied'))
    } catch {
      toast.error(tr('Couldn\'t copy the link'))
    }
  }

  async function disconnect(grant: Grant) {
    if (!window.confirm(tr('Disconnect {app}? It will no longer see your calendar or money.', { app: grant.name }))) return
    const { error } = await createClient().auth.oauth.revokeGrant({ clientId: grant.id })
    if (error) toast.error(tr('Couldn\'t disconnect it. Try again.'))
    else setGrants(gs => (gs ?? []).filter(g => g.id !== grant.id))
  }

  if (unavailable) return <p className="px-5 pb-5 text-sm text-muted-foreground">{tr('Connecting apps isn\'t available right now.')}</p>

  return (
    <div className="space-y-4 px-5 pb-5 pt-1">
      <p className="text-sm text-muted-foreground">{tr('Let Claude see and plan your calendar and money. In Claude, open Settings, then Connectors, add a custom connector and paste this link.')}</p>
      <button onClick={copy} aria-label={tr('Copy the link')} className="flex h-11 w-full items-center gap-2 rounded-full bg-muted/60 px-4 hover:bg-muted">
        <span className="min-w-0 flex-1 truncate text-left text-[13px]">{address}</span>
        <Copy className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
      {!!grants?.length && (
        <ul>
          {grants.map(g => (
            <li key={g.id} className="flex min-h-12 items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="block truncate text-[15px]">{g.name}</span>
                <span className="block text-xs text-muted-foreground">{tr('Since {date}', { date: new Date(g.since).toLocaleDateString(appLocale(), { day: 'numeric', month: 'long', year: 'numeric' }) })}</span>
              </span>
              <button onClick={() => disconnect(g)} className="h-11 shrink-0 text-sm font-semibold text-red-600 dark:text-red-400">{tr('Remove')}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
