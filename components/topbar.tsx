'use client'

import { useTranslation } from '@/contexts/TranslationContext'
import { Button } from '@/components/ui/button'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { NotificationCenter } from '@/components/notifications/NotificationCenter'
import { NotificationToast } from '@/components/notifications/NotificationToast'
import { ThemeSwitcher } from '@/components/theme-switcher' // Adjust path as needed
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import Greeting from '@/components/home/Greeting'
import { Search, User } from 'lucide-react'
import { NEW_NOTIFICATION } from '@/lib/notifications/live'

export function Topbar() {
  const { tr } = useTranslation()
  // On Home the bar is the top of the page: its colour, a larger picture and the greeting
  const home = usePathname() === '/protected'
  const [mounted, setMounted] = useState(false)
  const [notifications, setNotifications] = useState<any[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [activePreview, setActivePreview] = useState<any | null>(null)
  const [tick, setTick] = useState(0)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [name, setName] = useState<string | null>() // undefined until it is read
  
  const supabase = createClient()

  useEffect(() => { setMounted(true) }, [])

  // Load profile avatar and name, again on coming Home as they may have been changed
  useEffect(() => {
    const loadAvatar = async () => {
      const { data: auth } = await supabase.auth.getUser()
      if (!auth.user) return
      const { data } = await supabase
        .from('profiles')
        .select('avatar_url, name')
        .eq('id', auth.user.id)
        .single()
      setAvatarUrl(data?.avatar_url ?? null)
      setName(was => data?.name ?? (data ? null : was ?? null))
    }
    loadAvatar()
  }, [supabase, home])

  // Heartbeat to refresh time labels
  useEffect(() => {
    const timer = setInterval(() => setTick(t => t + 1), 60000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!mounted) return
    let channel: any
    const notificationSound = new Audio('/sounds/notification.mp3')

    const setup = async () => {
      await fetchNotifications()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      channel = supabase
        .channel('notifications-live')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
          payload => {
            const newNotif = payload.new
            setNotifications(prev => [newNotif, ...prev])
            setUnreadCount(prev => prev + 1)
            setActivePreview(newNotif)
            // Pages that show what it is about (Posts) read again
            window.dispatchEvent(new CustomEvent(NEW_NOTIFICATION, { detail: newNotif }))
            setTimeout(() => setActivePreview(null), 5000)
            notificationSound.play().catch(() => {})
          }
        ).subscribe()
    }
    setup()
    return () => { if (channel) supabase.removeChannel(channel) }
  }, [mounted])

  const fetchNotifications = async () => {
    try {
      const res = await fetch('/api/notifications?limit=10')
      if (!res.ok) return
      const data = await res.json()
      setNotifications(data.notifications || [])
      setUnreadCount(typeof data.unreadCount === 'number' ? data.unreadCount : 0)
    } finally { setLoading(false) }
  }

  // Re-sync when coming back to the app or after changes on the notifications page
  useEffect(() => {
    if (!mounted) return
    const resync = () => { if (document.visibilityState === 'visible') fetchNotifications() }
    document.addEventListener('visibilitychange', resync)
    window.addEventListener('notifications-changed', resync)
    return () => {
      document.removeEventListener('visibilitychange', resync)
      window.removeEventListener('notifications-changed', resync)
    }
  }, [mounted])

  // ── App Badging ─────────────────────────────────────────────────────────────
  // Sync the home-screen icon badge with the unread notification count.
  // navigator.setAppBadge() is supported in Chrome/Edge PWAs and iOS 16.4+ PWAs.
  useEffect(() => {
    if (typeof navigator === 'undefined') return
    if (!('setAppBadge' in navigator)) return
    if (unreadCount > 0) {
      ;(navigator as any).setAppBadge(unreadCount).catch(() => {})
    } else {
      ;(navigator as any).clearAppBadge().catch(() => {})
    }
  }, [unreadCount])

  // When the user brings the app back to the foreground with nothing unread,
  // ensure any residual badge left by the service worker is cleared.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && unreadCount === 0) {
        if ('clearAppBadge' in navigator) {
          ;(navigator as any).clearAppBadge().catch(() => {})
        }
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [unreadCount])
  // ────────────────────────────────────────────────────────────────────────────

  const markAsRead = async (id: string) => {
    const wasUnread = notifications.some(n => n.id === id && !n.read)
    setNotifications(prev => prev.map(n => (n.id === id ? { ...n, read: true } : n)))
    if (wasUnread) setUnreadCount(c => Math.max(0, c - 1))
    await fetch('/api/notifications/mark-read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ notificationId: id }) })
  }

  const markAllRead = async () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })))
    setUnreadCount(0)
    await fetch('/api/notifications/mark-read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ markAll: true }) })
  }

  return (
    <>
      <NotificationToast notification={activePreview} onClose={() => setActivePreview(null)} />
      
      <header className={`sticky top-0 z-50 w-full px-4 py-3 flex items-center justify-between ${home ? 'gap-2 bg-[#4c1d95] dark:bg-[#1b0f38]' : 'shadow-lg'}`} style={home ? undefined : { background: 'linear-gradient(90deg, #7c3aed 0%, #000 100%)' }}>
        <div className={`flex min-w-0 items-center gap-3 ${home ? 'flex-1' : ''}`}>
          <Link href="/protected/profile" aria-label={tr('Profile')} className="-m-1.5 flex-shrink-0 p-1.5">
            {avatarUrl ? (
              <Image
                src={avatarUrl}
                alt={tr('Profile')}
                width={home ? 48 : 32}
                height={home ? 48 : 32}
                className="aspect-square rounded-full object-cover ring-2 ring-white/60 hover:ring-white transition-all"
              />
            ) : (
              <div className={`${home ? 'h-12 w-12 bg-[#ffd166] text-[#4c1d95]' : 'h-8 w-8 bg-white/20 text-white hover:bg-white/30'} rounded-full transition-colors flex items-center justify-center`}>
                {home && name ? <span className="text-xl font-bold uppercase">{name.trim()[0]}</span> : <User size={home ? 24 : 18} />}
              </div>
            )}
          </Link>
          {home ? (
            <Greeting name={name} />
          ) : (
            <Link href="/protected" aria-label={tr('Go to home')} className="rounded-lg active:opacity-70 transition-opacity">
              <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-1">Mastery</h1>
            </Link>
          )}
        </div>

        <div className="flex items-center gap-1">
          {/* Ask Mastery: search everything you've written */}
          <Link
            href="/protected/ask"
            aria-label={tr('Ask Mastery')}
            className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/20 transition hover:bg-white/20 active:scale-95"
          >
            <Search className="h-[18px] w-[18px]" />
          </Link>
          {/* Home keeps its top calm: light or dark is changed from any other page */}
          {!home && <ThemeSwitcher />}
          <NotificationCenter 
            notifications={notifications} 
            unreadCount={unreadCount} 
            loading={loading}
            onMarkRead={markAsRead}
            onMarkAllRead={markAllRead}
          />
        </div>
      </header>
    </>
  )
}