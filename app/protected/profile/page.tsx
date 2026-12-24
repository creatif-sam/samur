'use client'

import { trNow } from '@/lib/i18n'
import { HelpTip } from '@/components/ui/help-tip'
import { useState, useEffect, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Profile } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import BusinessCardSection from '@/components/profile/BusinessCardSection'
import ConnectedApps from '@/components/connect/ConnectedApps'
import { useTranslation } from '@/contexts/TranslationContext'
import { LanguageSwitcher } from '@/components/language-switcher'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  LogOut, Camera, Save, Users, Trash2, AlertTriangle, UserPlus, Check,
  X, Clock, Link2Off, ChevronRight, Globe, DollarSign, CreditCard,
  Shield, Pencil, Target, BookOpen, Eye, Plug,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import UserProfilesList from '@/components/profile/UserProfilesList'
import PushNotificationManager from '@/components/PushNotificationManager'
import { useRouter } from 'next/navigation'
import { currencies } from '@/lib/currencies'
import { cn } from '@/lib/utils'
import { ProfileThemeCard } from '@/components/profile/ProfileThemeCard'
import { BellIcon } from '@/components/notifications/BellIcon'
import type { HelpTopic } from '@/lib/help'
import { EMPTY_THEMES, loadThemes, saveThemes, type Themes } from '@/lib/themes'

type PartnerPerson = { id: string; name: string; avatar_url: string | null }
type PartnerState = {
  partner: PartnerPerson | null
  incoming: { id: string; from: PartnerPerson }[]
  outgoing: { id: string; to: PartnerPerson }[]
}

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [uploading, setUploading] = useState(false)
  const [goalStats, setGoalStats] = useState({ total: 0, completed: 0 })
  const [meditationCount, setMeditationCount] = useState(0)
  const [visionCount, setVisionCount] = useState(0)
  const [partnerState, setPartnerState] = useState<PartnerState>({ partner: null, incoming: [], outgoing: [] })
  const [partnerBusy, setPartnerBusy] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [isAdminUser, setIsAdminUser] = useState(false)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [deleteType, setDeleteType] = useState<'account' | 'data' | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [selectedCurrency, setSelectedCurrency] = useState('USD')
  const [themes, setThemes] = useState<Themes>(EMPTY_THEMES)
  const [savingTheme, setSavingTheme] = useState(false)

  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const { language, setLanguage, t, tr } = useTranslation()

  useEffect(() => {
    fetchProfile()
    fetchStats()
    loadPartnerState()
    loadCurrency()
    fetch('/api/admin/users?check=1')
      .then(res => (res.ok ? res.json() : { isAdmin: false }))
      .then(data => setIsAdminUser(!!data.isAdmin))
      .catch(() => setIsAdminUser(false))
  }, [])

  const toggle = (key: string) => setExpanded(e => e === key ? null : key)

  /* ── data fetching ── */
  const fetchProfile = async () => {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data } = await supabase.from('profiles').select('*').eq('id', user.id).single()
    setProfile(data)
    setName(data?.name || '')
    setLoading(false)
  }

  const fetchStats = async () => {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const [goalsRes, medsRes, visionsRes] = await Promise.all([
      supabase.from('goals').select('status').eq('owner_id', user.id),
      supabase.from('meditations').select('id').eq('author_id', user.id),
      supabase.from('visions').select('id').eq('owner_id', user.id),
    ])
    const goals = goalsRes.data ?? []
    setGoalStats({ total: goals.length, completed: goals.filter(g => g.status === 'done').length })
    setMeditationCount(medsRes.data?.length ?? 0)
    setVisionCount(visionsRes.data?.length ?? 0)
  }

  // Partner and invites come from the server, which links/unlinks both sides together
  const loadPartnerState = async () => {
    try {
      const res = await fetch('/api/partner')
      if (res.ok) setPartnerState(await res.json())
    } catch { /* offline: keep what we have */ }
  }

  const partnerAction = async (payload: Record<string, unknown>, success: string) => {
    setPartnerBusy(true)
    try {
      const res = await fetch('/api/partner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || tr('Something went wrong'))
        return false
      }
      toast.success(success)
      await Promise.all([loadPartnerState(), fetchProfile()])
      return true
    } catch {
      toast.error(tr('You\'re offline. This will work when you reconnect.'))
      return false
    } finally {
      setPartnerBusy(false)
    }
  }

  const loadCurrency = async () => {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { themes: loaded, row } = await loadThemes(supabase, user.id, 'currency')
    if (typeof row?.currency === 'string') setSelectedCurrency(row.currency)
    setThemes(loaded)
  }

  const handleSaveThemes = async (next: Themes) => {
    setSavingTheme(true)
    const clean: Themes = {
      ...next,
      yearTheme: next.yearTheme.trim(),
      yearScripture: next.yearScripture.trim(),
      monthTheme: next.monthTheme.trim(),
      monthScripture: next.monthScripture.trim(),
    }
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setSavingTheme(false); toast.error(tr('Please sign in again')); return false }
    const result = await saveThemes(supabase, user.id, clean)
    setSavingTheme(false)
    if (result === 'error') { toast.error(tr('Couldn\'t save your themes. Try again.')); return false }
    if (result === 'no-month') {
      // Year and start date saved; the month needs the newest migration
      setThemes({ ...clean, themeMonth: null })
      toast.success(tr('Themes saved'))
      return true
    }
    if (result === 'no-dates') {
      // Only the words saved; the year and start date need the year_theme_start migration
      setThemes({ ...clean, themeYear: themes.themeYear, themeStart: themes.themeStart, themeMonth: null })
      toast.warning(tr('Themes saved, but the start date needs a database update first'))
      return true
    }
    setThemes(clean)
    toast.success(tr('Themes saved'))
    return true
  }

  const saveCurrency = async (code: string) => {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    await supabase.from('user_preferences').upsert({ user_id: user.id, currency: code })
    // Copied into the sign-in too, for connected apps like Claude (see TimezoneSync)
    if (user.user_metadata?.currency !== code) await supabase.auth.updateUser({ data: { currency: code } })
    setSelectedCurrency(code)
    toast.success(tr('Currency updated'))
  }

  /* ── mutations ── */
  const updateProfile = async () => {
    if (!profile) return
    const supabase = createClient()
    const { error } = await supabase.from('profiles').update({ name }).eq('id', profile.id)
    if (!error) { setProfile({ ...profile, name }); setEditing(false) }
  }

  const uploadAvatar = async (file: File) => {
    if (!profile) return
    setUploading(true)
    const supabase = createClient()
    const ext = file.name.split('.').pop()
    const path = `${profile.id}/${Date.now()}.${ext}`
    const { error } = await supabase.storage.from('avatars').upload(path, file)
    if (error) { setUploading(false); return }
    const { data } = supabase.storage.from('avatars').getPublicUrl(path)
    if (data?.publicUrl) {
      await supabase.from('profiles').update({ avatar_url: data.publicUrl }).eq('id', profile.id)
      // The business card shows the same photo; nothing happens without a card
      await supabase.from('business_cards')
        .update({ avatar_url: data.publicUrl, updated_at: new Date().toISOString() })
        .eq('user_id', profile.id)
      setProfile({ ...profile, avatar_url: data.publicUrl })
    }
    setUploading(false)
  }

  const sendPartnerInvite = async () => {
    if (!inviteEmail.trim()) return
    if (await partnerAction({ action: 'invite', email: inviteEmail.trim() }, trNow('Invite sent!'))) setInviteEmail('')
  }

  const acceptInvite = (requestId: string) => partnerAction({ action: 'accept', requestId }, trNow('Partner connected! 🎉'))
  const declineInvite = (requestId: string) => partnerAction({ action: 'decline', requestId }, trNow('Invite declined'))
  const cancelOutgoingInvite = (requestId: string) => partnerAction({ action: 'cancel', requestId }, trNow('Invite cancelled'))

  const removePartner = async () => {
    if (!window.confirm(tr('Disconnect from {value}? Shared goals and posts will stop being shared.', { value: partnerState.partner?.name || tr('your partner') }))) return
    await partnerAction({ action: 'disconnect' }, trNow('Partner disconnected'))
  }

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    window.location.href = '/auth/login'
  }

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="w-8 h-8 rounded-full border-2 border-violet-500 border-t-transparent animate-spin" />
    </div>
  )

  const partnerName = partnerState.partner?.name
  const completionPct = goalStats.total === 0 ? 0 : Math.round((goalStats.completed / goalStats.total) * 100)

  /* ── partner section content ── */
  const PartnerContent = () => {
  const { tr } = useTranslation()
  return ((
    <div className="px-5 pb-4 pt-1 space-y-3">
      {partnerState.partner ? (
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar className="w-9 h-9">
              <AvatarImage src={partnerState.partner.avatar_url ?? undefined} />
              <AvatarFallback className="bg-violet-100 dark:bg-violet-900/40 text-violet-600 font-bold text-sm">
                {tr(partnerState.partner.name[0]?.toUpperCase())}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{tr(partnerState.partner.name)}</p>
              <p className="text-xs text-muted-foreground">{tr('Connected ✓')}</p>
            </div>
          </div>
          <Button size="sm" variant="outline" className="text-destructive border-destructive/30 gap-1 text-xs shrink-0" onClick={removePartner} disabled={partnerBusy}>
            <Link2Off className="w-3 h-3" />{' '}{tr('Disconnect')}
          </Button>
        </div>
      ) : (
        <>
          {partnerState.incoming.map(req => (
            <div key={req.id} className="rounded-2xl border border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-950/40 p-3 space-y-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-violet-200 dark:bg-violet-800 flex items-center justify-center text-violet-700 font-bold text-xs">
                  {tr(req.from.name[0]?.toUpperCase())}
                </div>
                <div>
                  <p className="text-sm font-semibold">{tr(req.from.name)}</p>
                  <p className="text-xs text-muted-foreground">{tr('Wants to be your partner')}</p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" className="flex-1 gap-1 bg-violet-600 hover:bg-violet-700 h-8 text-xs" onClick={() => acceptInvite(req.id)} disabled={partnerBusy}><Check className="w-3 h-3" />{' '}{tr('Accept')}</Button>
                <Button size="sm" variant="outline" className="flex-1 h-8 text-xs" onClick={() => declineInvite(req.id)} disabled={partnerBusy}><X className="w-3 h-3" />{' '}{tr('Decline')}</Button>
              </div>
            </div>
          ))}

          {partnerState.outgoing.map(req => (
            <div key={req.id} className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
                <Clock className="w-3.5 h-3.5" />
                <div>
                  <p className="text-xs font-semibold">{tr('Invite sent to {name}', { name: req.to.name })}</p>
                  <p className="text-[10px] opacity-70">{tr('Waiting for acceptance…')}</p>
                </div>
              </div>
              <Button size="sm" variant="ghost" className="text-xs" onClick={() => cancelOutgoingInvite(req.id)} disabled={partnerBusy}>{tr('Cancel')}</Button>
            </div>
          ))}

          {partnerState.outgoing.length === 0 && (
            <form onSubmit={e => { e.preventDefault(); sendPartnerInvite() }} className="space-y-2">
              <p className="text-xs text-muted-foreground">{tr('Invite your accountability partner with the email they signed up with.')}</p>
              <Input
                type="email"
                inputMode="email"
                autoComplete="off"
                placeholder={tr('partner@example.com')}
                value={inviteEmail}
                onChange={e => setInviteEmail(e.target.value)}
                className="h-9 text-sm"
              />
              <Button type="submit" size="sm" className="w-full gap-1 bg-violet-600 hover:bg-violet-700 h-9 text-sm" disabled={!inviteEmail.trim() || partnerBusy}>
                <UserPlus className="w-3.5 h-3.5" /> {partnerBusy ? tr('Sending…') : tr('Send Invite')}
              </Button>
            </form>
          )}
        </>
      )}
    </div>
  ))
}

  return (
    <div className="min-h-screen bg-muted/40 pb-28">

      {/* ── HERO HEADER ── */}
      <div className="relative h-52 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-[#5B21B6] via-[#7C3AED] to-[#A78BFA]" />
        {/* decorative circles */}
        <div className="absolute -top-10 -right-10 w-48 h-48 rounded-full bg-white/5" />
        <div className="absolute -bottom-16 -left-8 w-56 h-56 rounded-full bg-white/5" />
        {/* logout */}
        <button onClick={handleLogout} className="absolute top-5 right-5 w-9 h-9 rounded-full bg-white/15 backdrop-blur-sm flex items-center justify-center">
          <LogOut className="w-4 h-4 text-white" />
        </button>
      </div>

      <div className="max-w-lg mx-auto px-4">

        {/* ── AVATAR + NAME ── */}
        <div className="flex flex-col items-center -mt-16 mb-6">
          <div className="relative">
            <Avatar className="w-28 h-28 border-4 border-background shadow-xl">
              <AvatarImage src={profile?.avatar_url || undefined} />
              <AvatarFallback className="text-3xl font-black bg-violet-100 text-violet-600">
                {name?.[0]?.toUpperCase() || 'U'}
              </AvatarFallback>
            </Avatar>
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) uploadAvatar(f) }} />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="absolute bottom-1 right-1 w-8 h-8 rounded-full bg-violet-600 shadow-lg flex items-center justify-center"
            >
              <Camera className="w-3.5 h-3.5 text-white" />
            </button>
          </div>

          <div className="mt-3 text-center">
            {editing ? (
              <div className="flex items-center gap-2 mt-1">
                <Input value={name} onChange={e => setName(e.target.value)} className="h-9 text-center font-bold" autoFocus />
                <button onClick={updateProfile} className="w-8 h-8 rounded-full bg-violet-600 flex items-center justify-center shrink-0"><Save className="w-3.5 h-3.5 text-white" /></button>
                <button onClick={() => setEditing(false)} className="w-8 h-8 rounded-full bg-muted flex items-center justify-center shrink-0"><X className="w-3.5 h-3.5" /></button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-black tracking-tight">{name || tr('Unnamed User')}</h1>
                <button onClick={() => setEditing(true)} className="w-7 h-7 rounded-full bg-muted flex items-center justify-center">
                  <Pencil className="w-3 h-3 text-muted-foreground" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* ── THEMES ── */}
        <ProfileThemeCard themes={themes} saving={savingTheme} onSave={handleSaveThemes} />

        {/* ── STATS ── */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          <StatCard2
            icon={<Target className="w-4 h-4 text-violet-600 dark:text-violet-400" />}
            iconBg="bg-violet-50 dark:bg-violet-950/30"
            label={tr('Goals')}
            value={goalStats.total}
          />
          <StatCard2
            icon={<Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
            iconBg="bg-emerald-50 dark:bg-emerald-950/30"
            label={tr('Completed')}
            value={`${completionPct}%`}
          />
          <StatCard2
            icon={<BookOpen className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
            iconBg="bg-blue-50 dark:bg-blue-950/30"
            label={tr('Meditations')}
            value={meditationCount}
          />
          <StatCard2
            icon={<Eye className="w-4 h-4 text-amber-500 dark:text-amber-400" />}
            iconBg="bg-amber-50 dark:bg-amber-950/30"
            label={tr('Visions')}
            value={visionCount}
          />
        </div>
        {/* ── SETTINGS GROUP 1 ── */}
        <div className="bg-background rounded-3xl shadow-sm overflow-hidden mb-4">
          {/* Partner */}
          <SettingsRow
            icon={<Users className="w-4 h-4" />}
            label={tr('Accountability Partner')}
            help="profile.partner"
            sublabel={partnerState.partner ? partnerName || tr('Connected') : partnerState.incoming.length ? tr('{incomingCount} {incomingCount:invite|invites} pending', { incomingCount: partnerState.incoming.length }) : partnerState.outgoing.length ? tr('Invite sent') : tr('None')}
            expanded={expanded === 'partner'}
            onTap={() => toggle('partner')}
          />
          {expanded === 'partner' && <PartnerContent />}

          <div className="h-px bg-border/50 mx-5" />

          {/* Language */}
          <SettingsRow
            icon={<Globe className="w-4 h-4" />}
            label={tr('Language')}
            sublabel={language === 'en' ? tr('English') : tr('Français')}
            expanded={expanded === 'language'}
            onTap={() => toggle('language')}
          />
          {expanded === 'language' && (
            <div className="px-5 pb-4 pt-1">
              <LanguageSwitcher currentLanguage={language} onLanguageChange={setLanguage} />
            </div>
          )}

          <div className="h-px bg-border/50 mx-5" />

          {/* Currency */}
          <SettingsRow
            icon={<DollarSign className="w-4 h-4" />}
            label={tr('Currency')}
            help="profile.currency"
            sublabel={currencies.find(c => c.code === selectedCurrency)?.label || selectedCurrency}
            expanded={expanded === 'currency'}
            onTap={() => toggle('currency')}
          />
          {expanded === 'currency' && (
            <div className="px-5 pb-4 pt-1 flex flex-wrap gap-2">
              {currencies.map(c => (
                <button
                  key={c.code}
                  onClick={() => saveCurrency(c.code)}
                  className={cn(
                    'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-semibold border transition-colors',
                    selectedCurrency === c.code
                      ? 'bg-violet-600 border-violet-600 text-white'
                      : 'border-border bg-muted text-foreground hover:border-violet-400'
                  )}
                >
                  <span>{c.symbol}</span> {c.code}
                  {selectedCurrency === c.code && <Check className="w-3 h-3" />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ── SETTINGS GROUP 2 ── */}
        <div className="bg-background rounded-3xl shadow-sm overflow-hidden mb-4">
          {/* Connected apps */}
          <SettingsRow
            icon={<Plug className="w-4 h-4" />}
            label={tr('Connected apps')}
            expanded={expanded === 'apps'}
            onTap={() => toggle('apps')}
          />
          {expanded === 'apps' && <ConnectedApps />}

          <div className="h-px bg-border/50 mx-5" />

          {/* Business Card */}
          <SettingsRow
            icon={<CreditCard className="w-4 h-4" />}
            label={tr('Business Card')}
            help="profile.businessCard"
            expanded={expanded === 'bizcard'}
            onTap={() => toggle('bizcard')}
          />
          {expanded === 'bizcard' && (
            <div className="px-5 pb-4 pt-1">
              <BusinessCardSection />
            </div>
          )}

          <div className="h-px bg-border/50 mx-5" />

          {/* Notifications */}
          <SettingsRow
            icon={<BellIcon className="w-4 h-4" />}
            label={tr('Push Notifications')}
            help="profile.notifications"
            expanded={expanded === 'notifications'}
            onTap={() => toggle('notifications')}
          />
          {expanded === 'notifications' && (
            <div className="px-5 pb-4 pt-1">
              <PushNotificationManager />
            </div>
          )}
        </div>

        {/* ── SETTINGS GROUP 3 — Danger ── */}
        <div className="bg-background rounded-3xl shadow-sm overflow-hidden mb-4 border border-destructive/20">
          <SettingsRow
            icon={<Shield className="w-4 h-4 text-orange-500" />}
            label={tr('Delete Specific Data')}
            help="profile.deleteData"
            labelClass="text-orange-600 dark:text-orange-400"
            onTap={() => { setDeleteType('data'); setShowDeleteDialog(true) }}
          />
          <div className="h-px bg-border/50 mx-5" />
          <SettingsRow
            icon={<Trash2 className="w-4 h-4 text-destructive" />}
            label={tr('Delete Account')}
            labelClass="text-destructive"
            onTap={() => { setDeleteType('account'); setShowDeleteDialog(true) }}
          />
        </div>

        {/* All users list — admins only (ADMIN_EMAILS) */}
        {isAdminUser && <div className="bg-background rounded-3xl shadow-sm overflow-hidden mb-4">
          <SettingsRow
            icon={<Users className="w-4 h-4" />}
            label={tr('All Users')}
            expanded={expanded === 'allusers'}
            onTap={() => toggle('allusers')}
          />
          {expanded === 'allusers' && (
            <div className="px-5 pb-4 pt-1">
              <UserProfilesList />
            </div>
          )}
        </div>}

        {/* Sign out */}
        <button
          onClick={handleLogout}
          className="w-full h-12 rounded-2xl border border-border text-sm font-semibold text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors flex items-center justify-center gap-2 mb-4"
        >
          <LogOut className="w-4 h-4" />{' '}{tr('Sign Out')}
        </button>

        <p className="text-center text-[10px] text-muted-foreground/50 pb-2">
          {t.profile.gdprNote}
        </p>
      </div>

      {/* Confirmation Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              {deleteType === 'account' ? tr('Delete Account') : tr('Delete Specific Data')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteType === 'account' ? (
                <>
                  {tr('You are about to permanently delete your entire account.')}
                  <p className="mt-2 font-semibold">{tr('Do you want to continue?')}</p>
                </>
              ) : (
                <>
                  {tr('Select specific types of data to delete while keeping your account active.')}
                  <p className="mt-2 font-semibold">{tr('Do you want to continue?')}</p>
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeleteType(null)}>{tr('Cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setShowDeleteDialog(false)
                router.push(deleteType === 'account' ? '/protected/delete-account' : '/protected/delete-data')
                setDeleteType(null)
              }}
              className={deleteType === 'account' ? 'bg-destructive hover:bg-destructive/90' : ''}
            >
              {tr('Continue')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function StatCard2({
  icon, iconBg, label, value,
}: {
  icon: React.ReactNode
  iconBg: string
  label: string
  value: string | number
}) {
  const { tr } = useTranslation()
  return (
    <div className="bg-background rounded-2xl p-4 flex flex-col gap-2 shadow-sm">
      <div className="flex items-center gap-2">
        <div className={`p-2 rounded-xl ${iconBg}`}>{icon}</div>
        <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground leading-tight">{tr(label)}</span>
      </div>
      <div className="text-2xl font-black text-foreground">{value}</div>
    </div>
  )
}

function SettingsRow({
  icon, label, sublabel, expanded, onTap, labelClass, help,
}: {
  icon: React.ReactNode
  label: string
  sublabel?: string
  expanded?: boolean
  onTap: () => void
  labelClass?: string
  help?: HelpTopic
}) {
  const { tr } = useTranslation()
  return (
    <div className="flex items-center transition-colors hover:bg-muted/40">
    <button onClick={onTap} className="flex min-w-0 flex-1 items-center gap-4 px-5 py-4">
      <div className="w-8 h-8 rounded-xl bg-muted flex items-center justify-center shrink-0 text-muted-foreground">
        {icon}
      </div>
      <div className="flex-1 text-left min-w-0">
        <p className={cn('text-sm font-semibold', labelClass)}>{tr(label)}</p>
        {sublabel && <p className="text-[11px] text-muted-foreground truncate">{tr(sublabel)}</p>}
      </div>
      <ChevronRight className={cn('w-4 h-4 text-muted-foreground/50 transition-transform shrink-0', expanded && 'rotate-90')} />
    </button>
    {help && <div className="pr-3"><HelpTip topic={help} /></div>}
    </div>
  )
}
