'use client'

import { appLocale, trNow } from '@/lib/i18n'
import { useTranslation } from '@/contexts/TranslationContext'
import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion' // Added for the Glide effect
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from 'sonner'
import { Bold, Italic, ListOrdered, BookOpen, X, Loader2, Brain, Search } from 'lucide-react'
import { toLocalDateKey } from '@/lib/dates'
import { clearDraft, loadDraft, saveDraft } from '@/lib/offline'
import DictationButton, { appendDictation } from '@/components/DictationButton'

type MeditationDraft = {
  title: string
  scripture: string
  lesson: string
  application: string
  prayer: string
  verseRef: string
  verseText: string
}
import { LOOKUP_TRANSLATIONS, lookUpVerse, lookupTranslation, type MemoryVerse } from '@/lib/meditations/memoryVerse'

// Tiptap Imports
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import Link from '@tiptap/extension-link'
import { useVisualViewport } from '@/lib/useVisualViewport'

export default function MeditationComposer({ meditation, onClose, onCreated }: any) {
  const { tr } = useTranslation()
  const [title, setTitle] = useState('')
  const [scripture, setScripture] = useState('')
  const [application, setApplication] = useState('')
  const [prayer, setPrayer] = useState('')
  const [visibility, setVisibility] = useState<'private' | 'shared'>('private')
  const [saving, setSaving] = useState(false)
  const [showCloseConfirm, setShowCloseConfirm] = useState(false)

  // Memory verse for the meditation's day (shared with the Memory Verse card)
  const verseDay = toLocalDateKey(meditation?.created_at ? new Date(meditation.created_at) : new Date())
  const [storedVerse, setStoredVerse] = useState<MemoryVerse | null>(null)
  const [verseRef, setVerseRef] = useState('')
  const [verseText, setVerseText] = useState('')
  const [verseTranslation, setVerseTranslation] = useState('kjv')
  const [lessonTick, setLessonTick] = useState(0)
  const draftKey = `meditation:${meditation?.id ?? 'new'}`
  const [lookingUp, setLookingUp] = useState(false)

  function isDirty() {
    const lessonContent = editor?.getHTML() || ''
    const verseChanged = verseRef !== (storedVerse?.reference ?? '') || verseText !== (storedVerse?.text ?? '')
    if (meditation) {
      return title !== meditation.title || scripture !== meditation.scripture ||
        application !== meditation.application || prayer !== meditation.prayer ||
        lessonContent !== (meditation.lesson || '') || verseChanged
    }
    return !!(title || scripture || application || prayer ||
      (lessonContent && lessonContent !== '<p></p>')) || verseChanged
  }

  function handleClose() {
    if (isDirty()) { setShowCloseConfirm(true) } else { onClose() }
  }

  const supabase = createClient()

  const editor = useEditor({
    extensions: [
      StarterKit,
      Link.configure({
        openOnClick: false,
        HTMLAttributes: {
          class: 'text-[#7c3aed] dark:text-[#a78bfa] underline font-semibold cursor-pointer',
        },
      }),
      Placeholder.configure({ placeholder: trNow('What is the Holy Spirit revealing to you?') }),
    ],
    content: meditation?.lesson || '',
    immediatelyRender: false,
    onUpdate: () => setLessonTick(t => t + 1),
    editorProps: {
      attributes: {
        class: 'prose prose-sm dark:prose-invert focus:outline-none min-h-[160px] md:min-h-[200px] p-4 bg-white/50 dark:bg-slate-900/50 text-slate-900 dark:text-slate-100 w-full font-poppins',
      },
    },
  })

  useEffect(() => {
    if (meditation && editor) {
      setTitle(meditation.title); setScripture(meditation.scripture);
      setApplication(meditation.application); setPrayer(meditation.prayer);
      setVisibility(meditation.visibility); editor.commands.setContent(meditation.lesson);
    }
  }, [meditation, editor])

  // Bring back an unsaved draft (closed by accident, or saved while offline)
  useEffect(() => {
    if (!editor) return
    const draft = loadDraft<MeditationDraft>(draftKey)
    if (!draft) return
    setTitle(draft.title); setScripture(draft.scripture)
    setApplication(draft.application); setPrayer(draft.prayer)
    setVerseRef(draft.verseRef); setVerseText(draft.verseText)
    editor.commands.setContent(draft.lesson)
    toast(tr('Draft restored'), {
      action: { label: tr('Discard'), onClick: () => { clearDraft(draftKey); onClose() } },
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor])

  // Keep a draft on the device while writing
  useEffect(() => {
    if (!editor || !isDirty()) return
    const timer = setTimeout(() => {
      saveDraft<MeditationDraft>(draftKey, {
        title, scripture, application, prayer, verseRef, verseText,
        lesson: editor.getHTML(),
      })
    }, 500)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, scripture, application, prayer, verseRef, verseText, lessonTick, editor])

  useEffect(() => {
    async function loadVerse() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data } = await supabase
        .from('memory_verses')
        .select('*')
        .eq('user_id', user.id)
        .eq('day', verseDay)
        .maybeSingle()
      if (!data) return
      setStoredVerse(data as MemoryVerse)
      // Don't overwrite a verse restored from a draft
      setVerseRef(prev => prev || data.reference)
      setVerseText(prev => prev || data.text)
      setVerseTranslation(lookupTranslation(data.translation))
    }
    loadVerse()
  }, [verseDay])

  async function lookUpMemoryVerse(reference = verseRef) {
    if (!reference.trim()) return
    setLookingUp(true)
    try {
      const found = await lookUpVerse(reference, verseTranslation)
      setVerseRef(found.reference)
      setVerseText(found.text)
    } catch {
      toast.error(tr('Couldn\'t find that verse. Check the reference, e.g. John 3:16, or type the text yourself.'))
    } finally {
      setLookingUp(false)
    }
  }

  // Saves the day's memory verse; returns false if it couldn't be saved
  async function saveMemoryVerse(userId: string) {
    const reference = verseRef.trim()
    const text = verseText.trim()
    if (!reference && !text) return true
    if (!reference || !text) {
      toast.error(tr('Add both the reference and the text of your memory verse'))
      return false
    }
    if (storedVerse && storedVerse.reference === reference && storedVerse.text === text) return true

    const { data, error } = await supabase
      .from('memory_verses')
      .upsert({
        user_id: userId,
        day: verseDay,
        reference,
        text,
        translation: verseTranslation,
        visibility: storedVerse?.visibility ?? 'shared',
        // A different verse starts fresh; correcting the text keeps progress
        memorized: storedVerse?.reference === reference ? storedVerse.memorized : false,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id,day' })
      .select()
      .single()
    if (error) {
      console.error('Failed to save memory verse', error)
      toast.error(tr('Meditation saved, but the memory verse couldn\'t be saved.'))
      return false
    }
    setStoredVerse(data as MemoryVerse)
    return true
  }

  const setBibleLink = () => {
    const previousUrl = editor?.getAttributes('link').href
    const url = window.prompt(tr('Enter Bible Reference:'), previousUrl)
    if (!url) return
    const finalUrl = url.includes('http') ? url : `https://www.biblegateway.com/passage/?search=${encodeURIComponent(url)}&version=NIV`
    editor?.chain().focus().extendMarkRange('link').setLink({ href: finalUrl }).run()
  }

  async function saveMeditation() {
    const lessonContent = editor?.getHTML() || ''

    // Validate all required fields
    if (!title.trim()) return toast.error(tr('Title is required ✍️'))
    if (!scripture.trim()) return toast.error(tr('Scripture reference is required 📖'))
    if (!lessonContent.trim() || lessonContent === '<p></p>') return toast.error(tr('Revelation/Lesson is required 💡'))
    if (!application.trim()) return toast.error(tr('Application is required 🚶'))
    if (!prayer.trim()) return toast.error(tr('Prayer is required 🙏'))
    if (!!verseRef.trim() !== !!verseText.trim()) return toast.error(tr('Add both the reference and the text of your memory verse 🧠'))

    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    // Set once: correcting a morning meditation later keeps it a morning one
    const period = new Date().getHours() < 12 ? 'morning' : 'evening'

    try {
      const payload = { author_id: user?.id, title, scripture, lesson: lessonContent, application, prayer, visibility }
      const { data, error } = meditation?.id
        ? await supabase.from('meditations').update(payload).eq('id', meditation.id).select().single()
        : await supabase.from('meditations').insert({ ...payload, period }).select().single()
      if (error) throw error

      if (user?.id) await saveMemoryVerse(user.id)

      toast.success(tr('Journal synced! 🤍'))

      // Notify partner if meditation is shared
      // Only when it becomes shared: not again each time it is corrected
      if (visibility === 'shared' && meditation?.visibility !== 'shared' && user?.id) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('partner_id, name')
          .eq('id', user.id)
          .single()

        if (profile?.partner_id) {
          // Send notification to partner via API
          fetch('/api/notifications/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              targetUserId: profile.partner_id,
              type: 'meditation',
              title: 'Partner Meditation',
              body: `${profile.name || 'Your partner'} completed their meditation! 🙏`,
              url: '/protected/posts?tab=meditations'
            })
          }).catch(err => console.error('Failed to send partner notification:', err))
        }
      }

      clearDraft(draftKey)
      onCreated?.(); onClose()
    } catch (err: any) {
      toast.error(err.message)
    } finally { setSaving(false) }
  }

  // While the on-screen keyboard is up, fit the sheet to what is still visible, so its
  // header and formatting buttons don't scroll away behind or above the keyboard (iOS)
  const visible = useVisualViewport()
  const fit = visible?.keyboardOpen ? visible : null

  if (!editor) return null

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end md:items-center justify-center bg-black/40 dark:bg-black/70 backdrop-blur-sm p-0 md:p-4 font-poppins overflow-y-auto"
      style={fit ? { top: fit.offsetTop, height: fit.height, bottom: 'auto' } : undefined}
    >

      {/* Background Overlay to close on PC */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={handleClose}
        className="absolute inset-0 -z-10"
      />

      {/* THE GLIDING CARD */}
      <motion.div
        initial={{ y: "100%", opacity: 0, scale: 0.95 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: "100%", opacity: 0 }}
        transition={{ type: "spring", damping: 25, stiffness: 200 }} // This is the "Glide" logic
        style={fit ? { height: fit.height } : undefined}
        className="w-full max-w-full h-[94dvh] md:h-auto md:max-h-[85dvh] md:max-w-3xl border-none shadow-2xl md:rounded-[32px] rounded-t-[40px] bg-white dark:bg-[#0f172a] flex flex-col overflow-hidden"
      >

        {/* Header */}
        <div className="bg-[#7c3aed] p-5 md:p-6 text-white flex justify-between items-center shrink-0">
          <div className="min-w-0">
            <h2 className="text-xl md:text-2xl font-semibold tracking-tight leading-none uppercase">{tr('Daily Bread')}</h2>
            <p className="text-[10px] uppercase font-semibold tracking-widest opacity-80 mt-2">
              {new Date(meditation?.created_at ?? Date.now()).toLocaleDateString(appLocale() ?? 'en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
            </p>
          </div>
          <button onClick={handleClose} className="bg-white/10 p-2.5 rounded-full hover:bg-white/20 transition-all active:scale-90">
            <X size={20} />
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 md:p-10 space-y-4 md:space-y-8 pb-8 md:pb-10">

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-8">
            <div className="space-y-2">
               <label className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-widest">{tr('Focus')}</label>
               <Input placeholder={tr('Title...')} value={title} onChange={(e) => setTitle(e.target.value)} className="rounded-2xl border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 h-12 font-semibold text-slate-900 dark:text-white w-full" />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-widest">{tr('Scripture')}</label>
              <Input placeholder={tr('e.g. Matthew 6:33')} value={scripture} onChange={(e) => setScripture(e.target.value)} className="rounded-2xl border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 h-12 text-slate-900 dark:text-white w-full" />
            </div>
          </div>

          <div className="space-y-2">
             <label className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-widest">{tr('Revelation')}</label>
             <div className="border-2 border-violet-50 dark:border-slate-800 rounded-[28px] overflow-hidden bg-white dark:bg-slate-900 w-full">
                <div className="flex items-center gap-1 p-3 border-b border-violet-50 dark:border-slate-800 bg-violet-50/20 dark:bg-slate-800/50 sticky top-0 z-10">
                  <RichButton icon={<Bold size={18}/>} onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive('bold')} />
                  <RichButton icon={<Italic size={18}/>} onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive('italic')} />
                  <RichButton icon={<ListOrdered size={18}/>} onClick={() => editor.chain().focus().toggleOrderedList().run()} active={editor.isActive('orderedList')} />
                  <div className="w-[1px] h-5 bg-slate-200 dark:bg-slate-700 mx-2" />
                  <RichButton icon={<BookOpen size={18}/>} onClick={setBibleLink} active={editor.isActive('link')} />
                  <DictationButton className="ml-auto w-9 h-9" onText={text => editor.chain().focus().insertContent(`${text} `).run()} />
                </div>
                <EditorContent editor={editor} />
             </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-widest">{tr('Application')}</label>
              <DictationButton className="w-8 h-8" onText={text => setApplication(a => appendDictation(a, text))} />
            </div>
            <Textarea placeholder={tr('Walk this out...')} value={application} onChange={(e) => setApplication(e.target.value)} className="rounded-2xl border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 text-slate-900 dark:text-white min-h-[110px] w-full" />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                <Brain size={12} className="text-[#7c3aed]" />{' '}{tr('Memory Verse')}{' '}<span className="normal-case tracking-normal font-medium">{tr('(optional)')}</span>
              </label>
              {scripture.trim() && verseRef.trim() !== scripture.trim() && (
                <button
                  type="button"
                  onClick={() => { setVerseRef(scripture); lookUpMemoryVerse(scripture) }}
                  className="text-[11px] font-semibold text-[#7c3aed] dark:text-violet-300 hover:underline"
                >
                  {tr('Use my scripture')}
                </button>
              )}
            </div>
            <div className="rounded-[24px] border-2 border-violet-50 dark:border-slate-800 bg-violet-50/30 dark:bg-slate-900/50 p-3 space-y-2">
              <div className="flex gap-2">
                <Input
                  placeholder={tr('Verse to remember today, e.g. Psalm 119:11')}
                  value={verseRef}
                  onChange={(e) => setVerseRef(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); lookUpMemoryVerse() } }}
                  className="rounded-2xl border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 h-11 text-slate-900 dark:text-white flex-1 min-w-0"
                />
                <select
                  value={verseTranslation}
                  onChange={(e) => setVerseTranslation(e.target.value)}
                  aria-label={tr('Translation')}
                  className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold px-2 text-slate-700 dark:text-slate-200"
                >
                  {LOOKUP_TRANSLATIONS.map(t => <option key={t.id} value={t.id}>{tr(t.label)}</option>)}
                </select>
                <button
                  type="button"
                  onClick={() => lookUpMemoryVerse()}
                  disabled={lookingUp || !verseRef.trim()}
                  title={tr('Look up verse')}
                  className="shrink-0 w-11 h-11 rounded-2xl bg-[#7c3aed] text-white flex items-center justify-center disabled:opacity-40 active:scale-95 transition-all"
                >
                  {lookingUp ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                </button>
              </div>
              <Textarea
                placeholder={tr('Verse text (look it up or type it)')}
                value={verseText}
                onChange={(e) => setVerseText(e.target.value)}
                className="rounded-2xl border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white min-h-[70px] w-full italic"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-widest">{tr('Prayer')}</label>
              <DictationButton className="w-8 h-8" onText={text => setPrayer(p => appendDictation(p, text))} />
            </div>
            <Textarea placeholder={tr('Seal in prayer...')} value={prayer} onChange={(e) => setPrayer(e.target.value)} className="rounded-2xl border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 text-slate-900 dark:text-white min-h-[110px] w-full" />
          </div>
        </div>

        {/* Footer */}
        <div style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 1rem)' }} className="bg-white/95 dark:bg-[#0f172a]/95 backdrop-blur-md p-4 md:p-8 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 md:gap-4 shrink-0 w-full">
          <Select value={visibility} onValueChange={(v: any) => setVisibility(v)}>
            <SelectTrigger className="w-full sm:w-[130px] rounded-xl border-slate-200 dark:border-slate-700 font-semibold text-xs h-12 bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="z-[110] rounded-2xl shadow-xl border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
              <SelectItem value="private">{tr('🔒 Private')}</SelectItem>
              <SelectItem value="shared">{tr('❤️ Shared')}</SelectItem>
            </SelectContent>
          </Select>

          <Button
            onClick={saveMeditation}
            disabled={saving}
            className="w-full sm:flex-1 md:flex-none rounded-full bg-[#7c3aed] px-10 h-12 font-semibold text-md shadow-lg shadow-violet-200 dark:shadow-none active:scale-95 transition-all"
          >
            {saving ? <Loader2 className="animate-spin h-5 w-5"/> : tr('Amen')}
          </Button>
        </div>

      </motion.div>

      {/* Discard confirmation */}
      {showCloseConfirm && (
        <div className="absolute inset-0 z-[110] flex items-end justify-center bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-white dark:bg-zinc-900 rounded-t-3xl shadow-2xl p-5 pb-10 space-y-4 animate-in slide-in-from-bottom duration-200">
            <div className="w-10 h-1 rounded-full bg-gray-300 dark:bg-zinc-700 mx-auto" />
            <h3 className="text-base font-bold text-center text-foreground">{tr('Discard meditation?')}</h3>
            <p className="text-sm text-center text-muted-foreground">{tr('Your unsaved changes will be lost.')}</p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowCloseConfirm(false)}
                className="flex-1 h-12 rounded-2xl border border-border bg-muted text-sm font-semibold text-foreground"
              >
                {tr('Keep editing')}
              </button>
              <button
                onClick={() => { setShowCloseConfirm(false); clearDraft(draftKey); onClose() }}
                className="flex-1 h-12 rounded-2xl bg-red-500 hover:bg-red-600 text-white text-sm font-bold"
              >
                {tr('Discard')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function RichButton({ icon, onClick, active }: any) {
  return (
    <button type="button" onClick={onClick} className={`p-2.5 rounded-xl transition-all ${active ? 'bg-white dark:bg-slate-700 text-[#7c3aed] dark:text-violet-300 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>
      {icon}
    </button>
  )
}