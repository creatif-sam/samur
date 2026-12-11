'use client'

import { appLocale, trNow } from '@/lib/i18n'
import { useTranslation } from '@/contexts/TranslationContext'
import { HelpTip } from '@/components/ui/help-tip'
import { useState, useEffect, useRef, useCallback } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import Highlight from '@tiptap/extension-highlight'
import Link from '@tiptap/extension-link'
import Placeholder from '@tiptap/extension-placeholder'
import Image from '@tiptap/extension-image'
import {
  ChevronLeft, Trash2, Calendar, Clock,
  Bold, Italic, List, ListOrdered, Plus,
  CheckSquare, Underline as UnderlineIcon, Strikethrough, Share2, FileDown,
  Highlighter, X, Copy, Undo2, Redo2, Heading2, Quote,
  MoreVertical, Pin, PinOff, Users, FolderInput, ListTodo, ImagePlus, Loader2,
} from 'lucide-react'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { uploadNoteImage } from '@/lib/notes/images'
import { Button } from '@/components/ui/button'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import { PLACEHOLDER_TITLES, type Page, type PagePatch } from './types'
import { clearDraft, isOffline, loadDraft, saveDraft } from '@/lib/offline'
import { exportPdf } from '@/lib/exportPdf'
import DictationButton from '@/components/DictationButton'
import { useVisualViewport } from '@/lib/useVisualViewport'

const HIGHLIGHT_COLORS = [
  { label: 'Yellow',  value: '#fef08a' },
  { label: 'Green',   value: '#bbf7d0' },
  { label: 'Sky',     value: '#bae6fd' },
  { label: 'Pink',    value: '#fbcfe8' },
  { label: 'Purple',  value: '#e9d5ff' },
  { label: 'Orange',  value: '#fed7aa' },
]

const SAVE_DELAY_MS = 800

type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'error' | 'offline'

const STATUS_LABEL: Record<SaveStatus, string> = {
  saved: 'Saved',
  unsaved: 'Editing…',
  saving: 'Saving…',
  error: 'Not saved',
  offline: 'Offline · kept on device',
}

type NoteDraft = { title: string; content: string }

type ThoughtEditorProps = {
  page: Pick<Page, 'id' | 'title' | 'content' | 'created_at' | 'pinned' | 'shared'>
  /** Show "Share with partner" (the user has a partner) */
  canShare?: boolean
  /** Close the editor and pick another section for this note */
  onMove?: () => void
  /** Called after the page is saved; `isEmpty` is true when the page has no title and no content. */
  onBack: (opts: { isEmpty: boolean }) => void
  onSaved: (patch: PagePatch) => void
  /** Omit to hide the delete button. */
  onDeletePage?: () => void
}

export function ThoughtEditor({ page, onBack, onSaved, onDeletePage, canShare = false, onMove }: ThoughtEditorProps) {
  const { tr } = useTranslation()
  const [title, setTitle] = useState(page.title)
  const [status, setStatus] = useState<SaveStatus>('saved')
  const [showColorPicker, setShowColorPicker] = useState(false)
  const [showShareModal, setShowShareModal] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [shareText, setShareText] = useState('')
  const [pinned, setPinned] = useState(!!page.pinned)
  const [shared, setShared] = useState(!!page.shared)
  const [uploading, setUploading] = useState(false)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const [supabase] = useState(createClient)
  const editorAreaRef = useRef<HTMLDivElement>(null)

  // Latest values typed vs. last values confirmed by the database
  const latestRef = useRef({ title: page.title, content: page.content ?? '' })
  const savedRef = useRef({ ...latestRef.current })
  const saveTimerRef = useRef<number | null>(null)
  // Saves run one after another so an older save can never land after a newer one
  const saveChainRef = useRef<Promise<void>>(Promise.resolve())
  const deletedRef = useRef(false)
  // Keep the latest callback without making the save function change identity
  const onSavedRef = useRef(onSaved)
  useEffect(() => { onSavedRef.current = onSaved }, [onSaved])

  const isDirty = () =>
    latestRef.current.title !== savedRef.current.title ||
    latestRef.current.content !== savedRef.current.content

  // Unsaved changes are mirrored to the device so closing the app offline loses nothing
  const draftKey = `note:${page.id}`
  const backupDraft = () => {
    if (isDirty()) saveDraft<NoteDraft>(draftKey, { ...latestRef.current })
  }

  const flushSave = useCallback((): Promise<void> => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
    saveChainRef.current = saveChainRef.current.then(async () => {
      if (deletedRef.current || !isDirty()) return
      const snapshot = { ...latestRef.current }
      setStatus('saving')
      const updated_at = new Date().toISOString()
      const { error } = await supabase
        .from('pages')
        .update({ title: snapshot.title, content: snapshot.content, updated_at })
        .eq('id', page.id)
      if (error) {
        backupDraft()
        setStatus(isOffline() ? 'offline' : 'error')
        return
      }
      savedRef.current = snapshot
      if (!isDirty()) clearDraft(draftKey)
      onSavedRef.current({ id: page.id, title: snapshot.title, content: snapshot.content, updated_at })
      setStatus(isDirty() ? 'unsaved' : 'saved')
    })
    return saveChainRef.current
  }, [page.id, supabase])

  const scheduleSave = useCallback(() => {
    backupDraft()
    setStatus('unsaved')
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current)
    saveTimerRef.current = window.setTimeout(() => { void flushSave() }, SAVE_DELAY_MS)
  }, [flushSave])

  // --- TIPTAP CONFIGURATION ---
  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      TaskList,
      TaskItem.configure({
        nested: true,
      }),
      Highlight.configure({ multicolor: true }),
      Link.configure({
        autolink: true,
        linkOnPaste: true,
        openOnClick: true,
        defaultProtocol: 'https',
        HTMLAttributes: {
          class: 'text-[#7719aa] dark:text-[#a78bfa] underline underline-offset-2 cursor-pointer',
          target: '_blank',
          rel: 'noopener noreferrer',
        },
      }),
      Placeholder.configure({ placeholder: trNow('Start writing…') }),
      Image.configure({ HTMLAttributes: { class: 'rounded-xl max-w-full h-auto my-3' } }),
    ],
    content: page.content || '',
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: 'prose dark:prose-invert focus:outline-none max-w-none min-h-[500px] text-[16px] leading-[1.65] font-medium text-slate-700 dark:text-slate-300',
      },
    },
    onUpdate: ({ editor }) => {
      latestRef.current.content = editor.getHTML()
      scheduleSave()
    },
  })

  // Bring back changes that never reached the server (e.g. app closed while offline)
  useEffect(() => {
    if (!editor) return
    const draft = loadDraft<NoteDraft>(draftKey)
    if (!draft) return
    if (draft.title === savedRef.current.title && draft.content === savedRef.current.content) {
      clearDraft(draftKey)
      return
    }
    latestRef.current = { title: draft.title, content: draft.content }
    setTitle(draft.title)
    editor.commands.setContent(draft.content, { emitUpdate: false })
    toast(tr('Restored changes that hadn\'t been saved yet'))
    scheduleSave()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor])

  // Retry as soon as the connection comes back
  useEffect(() => {
    const onOnline = () => { void flushSave() }
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [flushSave])

  // Save straight away when the app is backgrounded or closed, and when leaving the editor
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') void flushSave() }
    const onPageHide = () => { void flushSave() }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onPageHide)
      void flushSave()
    }
  }, [flushSave])

  // --- SCROLL EDITOR INTO VIEW ON MOUNT ---
  useEffect(() => {
    if (editor && editorAreaRef.current) {
      // Small delay to ensure DOM is ready
      const timer = setTimeout(() => {
        editorAreaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        editor.commands.focus('end') // Focus cursor at end of content
      }, 300)
      return () => clearTimeout(timer)
    }
  }, [editor])

  function handleTitleChange(value: string) {
    setTitle(value)
    latestRef.current.title = value
    scheduleSave()
  }

  async function handleBack() {
    await flushSave()
    const isEmpty =
      PLACEHOLDER_TITLES.includes(latestRef.current.title.trim().toLowerCase()) &&
      (editor?.isEmpty ?? !latestRef.current.content)
    onBack({ isEmpty })
  }

  function handleDelete() {
    deletedRef.current = true
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current)
    setShowDeleteConfirm(false)
    onDeletePage?.()
  }

  async function togglePin() {
    const next = !pinned
    setPinned(next)
    const { error } = await supabase.from('pages').update({ is_pinned: next }).eq('id', page.id)
    if (error) { setPinned(!next); toast.error(tr('Couldn\'t update the pin')); return }
    onSavedRef.current({ id: page.id, pinned: next })
    toast.success(next ? tr('Pinned to the top') : tr('Unpinned'))
  }

  async function toggleShare() {
    const next = !shared
    setShared(next)
    const { error } = await supabase.from('pages').update({ shared: next }).eq('id', page.id)
    if (error) { setShared(!next); toast.error(tr('Couldn\'t change sharing')); return }
    onSavedRef.current({ id: page.id, shared: next })
    toast.success(next ? tr('Your partner can now read this note') : tr('This note is private again'))
  }

  async function handleImageFile(file: File | undefined) {
    if (!file || !editor) return
    setUploading(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error(trNow('Sign in to add photos'))
      const url = await uploadNoteImage(supabase, user.id, file)
      editor.chain().focus().setImage({ src: url, alt: file.name }).createParagraphNear().run()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tr('Couldn\'t add the photo'))
    } finally {
      setUploading(false)
      if (imageInputRef.current) imageInputRef.current.value = ''
    }
  }

  // Unchecked checklist items become planner to-dos (skipping ones already there)
  // Unticked checklist items and bullet points become planner to-dos, in note order.
  // Each takes its own line only; nested items are visited and added on their own.
  async function sendChecklistToTodos() {
    if (!editor) return
    const items: string[] = []
    editor.state.doc.descendants((node, _pos, parent) => {
      const bullet = node.type.name === 'listItem' && parent?.type.name === 'bulletList'
      const task = node.type.name === 'taskItem' && !node.attrs.checked
      if (bullet || task) {
        const text = (node.firstChild?.textContent ?? '').trim()
        if (text) items.push(text)
      }
      return true
    })
    if (items.length === 0) { toast(tr('No checklist items or bullet points in this note')); return }
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data: existing, error: readError } = await supabase.from('planner_todos').select('text').eq('user_id', user.id)
    if (readError) { toast.error(tr('Couldn\'t reach your to-do list')); return }
    const have = new Set((existing ?? []).map((t: { text: string }) => t.text.trim().toLowerCase()))
    const fresh = [...new Set(items)].filter(t => !have.has(t.toLowerCase()))
    if (fresh.length === 0) { toast(tr('Those items are already in your to-do list')); return }
    const { error } = await supabase.from('planner_todos').insert(fresh.map(text => ({ user_id: user.id, text })))
    if (error) { toast.error(tr('Couldn\'t add the to-dos')); return }
    toast.success(tr('Added {freshCount} {freshCount:to-do|to-dos} to your planner', { freshCount: fresh.length }))
  }

  function htmlToPlainText(html: string): string {
    const div = document.createElement('div')
    div.innerHTML = html
    return div.textContent ?? div.innerText ?? ''
  }

  function shareAsText() {
    setShareText(htmlToPlainText(editor?.getHTML() ?? ''))
    setShowShareModal(true)
  }

  // While the on-screen keyboard is up, fit the editor to the part of the screen still
  // visible, so the formatting toolbar (the last row) sits right above the keyboard.
  const visible = useVisualViewport()
  const keyboardOpen = !!visible?.keyboardOpen

  // The writing area just got shorter: keep the line being typed in view
  useEffect(() => {
    if (!keyboardOpen || !editor?.isFocused) return
    const id = requestAnimationFrame(() => editor.commands.scrollIntoView())
    return () => cancelAnimationFrame(id)
  }, [keyboardOpen, visible?.height, editor])

  if (!editor) return null

  return (
    <div
      className="fixed top-0 left-0 right-0 z-[60] bg-white dark:bg-[#0f172a] flex flex-col animate-in slide-in-from-right duration-300 overflow-hidden font-poppins transition-colors duration-500"
      style={keyboardOpen && visible ? { height: visible.height, top: visible.offsetTop } : { height: '100dvh' }}
    >

      {/* MOBILE HEADER - VIOLET THEME */}
      <header className="flex items-center justify-between px-3 h-14 bg-[#7719aa] dark:bg-[#581c87] text-white shrink-0 shadow-lg">
        <Button variant="ghost" size="sm" onClick={handleBack} className="text-white font-medium uppercase text-[11px] tracking-widest hover:bg-white/10">
          <ChevronLeft className="w-5 h-5 mr-0.5" />{' '}{tr('Back')}
        </Button>
        <div className="flex items-center gap-3">
          <span className={cn('text-[9px] font-bold uppercase tracking-widest', status === 'error' ? 'text-red-200' : status === 'offline' ? 'text-amber-200' : 'opacity-60')}>
            {tr(STATUS_LABEL[status])}
          </span>
          {pinned && <Pin className="w-3.5 h-3.5 text-white/70" aria-label={tr('Pinned')} />}
          {shared && <Users className="w-3.5 h-3.5 text-white/70" aria-label={tr('Shared with partner')} />}
          <HelpTip topic="notes.editor" tone="onDark" />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-white hover:bg-white/10" aria-label={tr('Note options')}>
                <MoreVertical className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            {/* z-[70]: the menu is rendered at the end of the page, so it must sit above this full-screen editor (z-[60]) */}
            <DropdownMenuContent align="end" className="z-[70] w-56 rounded-2xl">
              <DropdownMenuItem onClick={togglePin} className="gap-2">
                {pinned ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />} {pinned ? tr('Unpin') : tr('Pin to top')}
              </DropdownMenuItem>
              {canShare && (
                <DropdownMenuItem onClick={toggleShare} className="gap-2">
                  <Users className="w-4 h-4" /> {shared ? tr('Stop sharing with partner') : tr('Share with partner')}
                </DropdownMenuItem>
              )}
              {onMove && (
                <DropdownMenuItem onClick={async () => { await flushSave(); onMove() }} className="gap-2">
                  <FolderInput className="w-4 h-4" />{' '}{tr('Move to…')}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={sendChecklistToTodos} className="gap-2">
                <ListTodo className="w-4 h-4" />{' '}{tr('Checklist & bullets → planner to-dos')}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => exportPdf({
                  title: latestRef.current.title || 'Untitled',
                  subtitle: new Date(page.created_at).toLocaleDateString(appLocale(), { dateStyle: 'long' }),
                  html: editor?.getHTML() ?? latestRef.current.content,
                })}
                className="gap-2"
              >
                <FileDown className="w-4 h-4" />{' '}{tr('Export PDF')}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={shareAsText} className="gap-2">
                <Share2 className="w-4 h-4" />{' '}{tr('Share as text')}
              </DropdownMenuItem>
              {onDeletePage && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setShowDeleteConfirm(true)} className="gap-2 text-red-600 focus:text-red-600">
                    <Trash2 className="w-4 h-4" />{' '}{tr('Delete note')}
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button size="sm" onClick={handleBack} className="h-8 px-4 bg-white text-[#7719aa] font-bold uppercase text-[10px] rounded-full shadow-sm active:scale-95">
            {tr('Done')}
          </Button>
        </div>
      </header>

      <main className="flex-grow overflow-y-auto bg-white dark:bg-[#0f172a] flex flex-col">
        {/* TITLE AREA */}
        <div className="px-6 py-8 space-y-3">
          <input
            type="text"
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            placeholder={tr('Title')}
            className="w-full text-2xl font-semibold tracking-tight bg-transparent border-none focus:ring-0 focus:outline-none p-0 text-[#7719aa] dark:text-[#a78bfa] placeholder:text-slate-300 dark:placeholder:text-slate-700"
          />
          <div className="flex items-center gap-4 text-[10px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-widest">
            <span className="flex items-center gap-1.5"><Calendar className="w-3 h-3" /> {new Date(page.created_at).toLocaleDateString(appLocale())}</span>
            <span className="flex items-center gap-1.5"><Clock className="w-3 h-3" /> {new Date(page.created_at).toLocaleTimeString(appLocale(), { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
        </div>

        {/* WRITING AREA */}
        <div
          ref={editorAreaRef}
          className="flex-grow px-6 pb-20 cursor-text"
          onClick={() => editor.commands.focus()}
        >
          <EditorContent editor={editor} />
        </div>
      </main>

      {/* COLOR PICKER ROW — slides in when highlight button is tapped */}
      {showColorPicker && (
        <div className="flex items-center justify-around px-4 py-2 bg-white dark:bg-zinc-900 border-t border-gray-200 dark:border-zinc-700 shrink-0">
          {HIGHLIGHT_COLORS.map(c => (
            <button
              key={c.value}
              onMouseDown={e => {
                e.preventDefault()
                editor.chain().focus().setHighlight({ color: c.value }).run()
                setShowColorPicker(false)
              }}
              className="w-8 h-8 rounded-full border-2 border-white dark:border-zinc-700 shadow-md active:scale-90 transition-transform"
              style={{ backgroundColor: c.value }}
              aria-label={tr(c.label)}
            />
          ))}
          {/* Remove highlight */}
          <button
            onMouseDown={e => {
              e.preventDefault()
              editor.chain().focus().unsetHighlight().run()
              setShowColorPicker(false)
            }}
            className="w-8 h-8 rounded-full border-2 border-gray-200 dark:border-zinc-600 bg-white dark:bg-zinc-800 flex items-center justify-center text-gray-400 active:scale-90 transition-transform"
            aria-label={tr('Remove highlight')}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* KEYBOARD TOOLBAR — sits right above the virtual keyboard, scrolls sideways on narrow screens */}
      <div className="flex items-center overflow-x-auto bg-white dark:bg-zinc-900 border-t border-gray-200 dark:border-zinc-700 shrink-0 [scrollbar-width:none]" style={{ paddingBottom: keyboardOpen ? 0 : 'env(safe-area-inset-bottom)' }}>
        <DictationButton className="shrink-0 w-11 h-11" onText={text => editor.chain().focus().insertContent(`${text} `).run()} />
        <ToolbarBtn
          label={tr('Add photo')}
          onClick={() => imageInputRef.current?.click()}
          disabled={uploading}
          icon={uploading ? <Loader2 size={20} className="animate-spin" /> : <ImagePlus size={20} />}
        />
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={e => handleImageFile(e.target.files?.[0])}
        />
        <ToolbarBtn label={tr('Undo')} onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()} icon={<Undo2 size={20} />} />
        <ToolbarBtn label={tr('Redo')} onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()} icon={<Redo2 size={20} />} />
        <ToolbarBtn label={tr('New line')} onClick={() => editor.chain().focus().insertContent('<p></p>').run()} icon={<Plus size={20} />} />
        <ToolbarBtn label={tr('Heading')} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} active={editor.isActive('heading', { level: 2 })} icon={<Heading2 size={20} />} />
        <ToolbarBtn label={tr('Checklist')} onClick={() => editor.chain().focus().toggleTaskList().run()} active={editor.isActive('taskList')} icon={<CheckSquare size={20} />} />
        <ToolbarBtn label={tr('Bullet list')} onClick={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive('bulletList')} icon={<List size={20} />} />
        <ToolbarBtn label={tr('Numbered list')} onClick={() => editor.chain().focus().toggleOrderedList().run()} active={editor.isActive('orderedList')} icon={<ListOrdered size={20} />} />
        <ToolbarBtn label={tr('Quote')} onClick={() => editor.chain().focus().toggleBlockquote().run()} active={editor.isActive('blockquote')} icon={<Quote size={20} />} />
        <ToolbarBtn label={tr('Strikethrough')} onClick={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive('strike')} icon={<Strikethrough size={20} />} />
        <ToolbarBtn label={tr('Bold')} onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive('bold')} icon={<Bold size={20} strokeWidth={2.5} />} />
        <ToolbarBtn label={tr('Italic')} onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive('italic')} icon={<Italic size={20} />} />
        <ToolbarBtn label={tr('Underline')} onClick={() => editor.chain().focus().toggleUnderline().run()} active={editor.isActive('underline')} icon={<UnderlineIcon size={20} />} />
        <ToolbarBtn
          label={tr('Highlight')}
          onClick={() => setShowColorPicker(v => !v)}
          active={showColorPicker || editor.isActive('highlight')}
          icon={<Highlighter size={20} />}
        />
      </div>

      {/* DELETE CONFIRM SHEET */}
      {showDeleteConfirm && (
        <div className="absolute inset-0 z-[9999] flex items-end justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-full bg-white dark:bg-zinc-900 rounded-t-3xl overflow-hidden shadow-2xl">
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-10 h-1 rounded-full bg-gray-300 dark:bg-zinc-700" />
            </div>
            <div className="px-5 pt-3 pb-8 space-y-4">
              <h3 className="font-bold text-base text-center text-foreground">{tr('Delete this page?')}</h3>
              <p className="text-sm text-center text-muted-foreground">{tr('"{value}" will be deleted. You can undo for a few seconds.', { value: title || tr('Untitled') })}</p>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="flex-1 h-12 rounded-2xl border border-border bg-muted text-sm font-semibold text-foreground"
                >
                  {tr('Cancel')}
                </button>
                <button
                  onClick={handleDelete}
                  className="flex-1 h-12 rounded-2xl bg-red-500 hover:bg-red-600 text-white text-sm font-bold"
                >
                  {tr('Delete')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SHARE MODAL */}
      {showShareModal && (
        <div className="absolute inset-0 z-[9999] flex items-end justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-full bg-white dark:bg-zinc-900 rounded-t-3xl overflow-hidden shadow-2xl">
            {/* Handle bar */}
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-10 h-1 rounded-full bg-gray-300 dark:bg-zinc-700" />
            </div>
            <div className="px-5 pt-3 pb-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-base text-foreground">{title || tr('Untitled')}</h3>
                <button
                  onClick={() => setShowShareModal(false)}
                  className="w-7 h-7 rounded-full bg-muted flex items-center justify-center"
                >
                  <X className="w-4 h-4 text-muted-foreground" />
                </button>
              </div>
              <pre className="text-sm whitespace-pre-wrap bg-slate-50 dark:bg-zinc-800 rounded-2xl p-4 max-h-44 overflow-y-auto text-slate-700 dark:text-slate-300 font-sans leading-relaxed">
                {shareText || tr('(empty note)')}
              </pre>
            </div>
            <div className="flex gap-3 px-5 pb-8">
              <button
                onClick={async () => {
                  await navigator.clipboard.writeText(`${title}\n\n${shareText}`)
                  toast.success(tr('Copied to clipboard'))
                  setShowShareModal(false)
                }}
                className="flex-1 flex items-center justify-center gap-2 h-12 rounded-2xl border border-border bg-muted text-sm font-semibold text-foreground"
              >
                <Copy className="w-4 h-4" />{' '}{tr('Copy')}
              </button>
              <button
                onClick={async () => {
                  if (navigator.share) {
                    try {
                      await navigator.share({ title, text: `${title}\n\n${shareText}` })
                      setShowShareModal(false)
                    } catch { /* dismissed */ }
                  } else {
                    await navigator.clipboard.writeText(`${title}\n\n${shareText}`)
                    toast.success(tr('Copied to clipboard'))
                    setShowShareModal(false)
                  }
                }}
                className="flex-1 flex items-center justify-center gap-2 h-12 rounded-2xl bg-[#7719aa] hover:bg-[#6a1799] text-white text-sm font-semibold"
              >
                <Share2 className="w-4 h-4" />{' '}{tr('Share')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

type ToolbarBtnProps = {
  label: string
  onClick: () => void
  icon: React.ReactNode
  active?: boolean
  disabled?: boolean
}

function ToolbarBtn({ label, onClick, active = false, icon, disabled }: ToolbarBtnProps) {
  const { tr } = useTranslation()
  return (
    <button
      aria-label={tr(label)}
      title={tr(label)}
      onMouseDown={e => { e.preventDefault(); if (!disabled) onClick() }}
      disabled={disabled}
      className={cn(
        'flex-1 min-w-11 shrink-0 flex items-center justify-center h-12 transition-colors',
        disabled
          ? 'text-gray-300 dark:text-zinc-600'
          : active
            ? 'text-[#7719aa] dark:text-[#a78bfa] bg-violet-50 dark:bg-violet-950/30'
            : 'text-gray-500 dark:text-zinc-400'
      )}
    >
      {icon}
    </button>
  )
}
