'use client'

import { useTranslation } from '@/contexts/TranslationContext'
import { trNow } from '@/lib/i18n'
import { useState, useEffect, useMemo, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { ThoughtBookHeader } from './ThoughtBookHeader'
import { NotebookLibrary, type LibraryView } from './NotebookLibrary'
import { SectionList } from './SectionList'
import { PageList } from './PageList'
import { ThoughtEditor } from './ThoughtEditor'
import { AddNotebookDialog } from './AddNotebookDialog'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { AlertTriangle, Trash2, FolderInput, ChevronRight, X, Pin, PinOff } from 'lucide-react'
import { SharedNoteViewer } from './SharedNoteViewer'
import { PAGE_LIST_COLUMNS, createQuickNote, fetchPage } from '@/lib/notes/data'
import { restoreNote, trashReady } from '@/lib/notes/trash'
import { isBlankNote } from '@/lib/notes/recent'
import { TrashView } from './TrashView'
import { MAX_PINNED_NOTEBOOKS, type Notebook, type Page, type PagePatch, type Section } from './types'

const ACTIVE_NOTEBOOK_KEY = 'active_notebook_id'
const ACTIVE_SECTION_KEY = 'active_section_id'
// Pins used to live only in this browser; they are moved to the database once
const LEGACY_PINNED_KEY = 'pinned_notebook_ids'
const UNDO_WINDOW_MS = 5000

type ThoughtBookProps = {
  notebooks: Notebook[]
  onRefresh: () => Promise<void>
  onPagePatched: (patch: PagePatch) => void
  userId: string | null
}

type DeletableTable = 'notebooks' | 'sections' | 'pages'

function storageGet(key: string) {
  try { return localStorage.getItem(key) } catch { return null }
}
function storageSet(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch { /* storage unavailable */ }
}

export function ThoughtBook({ notebooks, onRefresh, onPagePatched, userId }: ThoughtBookProps) {
  const { tr } = useTranslation()
  const [activeNotebookId, setActiveNotebookId] = useState<string | null>(null)
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null)
  const [editingPage, setEditingPage] = useState<Page | null>(null)
  const [navigationSource, setNavigationSource] = useState<'recent' | 'normal'>('normal')
  // Items deleted but still inside the undo window
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set())

  const [showAddNotebook, setShowAddNotebook] = useState(false)
  const [notebookToDelete, setNotebookToDelete] = useState<Notebook | null>(null)
  const [sectionToDelete, setSectionToDelete] = useState<Section | null>(null)
  const [itemToRename, setItemToRename] = useState<Notebook | Section | null>(null)
  const [isAddingSection, setIsAddingSection] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [isProcessing, setIsProcessing] = useState(false)

  const [libraryView, setLibraryView] = useState<LibraryView>({ mode: 'recent', kind: 'all' })

  // --- The ⋯ menu of a recent note ---
  const [recentPageAction, setRecentPageAction] = useState<{ page: Page; section: Section; notebook: Notebook } | null>(null)
  const [moveStep, setMoveStep] = useState<'pick-notebook' | 'pick-section' | null>(null)
  const [moveTargetNotebook, setMoveTargetNotebook] = useState<Notebook | null>(null)

  const [supabase] = useState(createClient)
  // Deleted things are kept 30 days (once the trash migration is run)
  const [hasTrash, setHasTrash] = useState(false)
  const [showTrash, setShowTrash] = useState(false)
  useEffect(() => { if (userId) trashReady(supabase).then(setHasTrash).catch(() => {}) }, [userId, supabase])
  const legacyPinsMigrated = useRef(false)

  // Partner and the notes they've shared with you (read-only)
  const [partnerName, setPartnerName] = useState<string | null>(null)
  const [sharedWithMe, setSharedWithMe] = useState<Page[]>([])
  const [viewingShared, setViewingShared] = useState<Page | null>(null)
  const [opening, setOpening] = useState(false)
  const deepLinkHandled = useRef(false)

  useEffect(() => {
    if (!userId) return
    ;(async () => {
      const { data: me } = await supabase.from('profiles').select('partner_id').eq('id', userId).maybeSingle()
      if (!me?.partner_id) return
      const [{ data: partner }, { data: shared, error }] = await Promise.all([
        supabase.from('profiles').select('name').eq('id', me.partner_id).maybeSingle(),
        supabase
          .from('pages')
          .select(PAGE_LIST_COLUMNS)
          .eq('shared', true)
          .order('updated_at', { ascending: false, nullsFirst: false })
          .limit(50),
      ])
      setPartnerName(partner?.name || 'Your partner')
      if (error) return
      // RLS returns my shared notes too; keep only the partner's
      const mySections = new Set(notebooks.flatMap(nb => (nb.sections ?? []).map(sec => sec.id)))
      setSharedWithMe(((shared ?? []) as unknown as Page[]).filter(pg => !mySections.has(pg.section_id)))
    })()
  }, [userId, notebooks.length])

  // /protected/note?page=<id> opens that note (e.g. from the Bible reader)
  useEffect(() => {
    if (deepLinkHandled.current || notebooks.length === 0) return
    const pageId = new URLSearchParams(window.location.search).get('page')
    if (!pageId) return
    deepLinkHandled.current = true
    window.history.replaceState(null, '', window.location.pathname)
    const notebook = notebooks.find(nb => (nb.sections ?? []).some(sec => (sec.pages ?? []).some(pg => pg.id === pageId)))
    const section = notebook?.sections?.find(sec => (sec.pages ?? []).some(pg => pg.id === pageId))
    const page = section?.pages?.find(pg => pg.id === pageId)
    if (!notebook || !section || !page) {
      // Maybe your partner's, shared with you
      fetchPage(supabase, pageId)
        .then(theirs => (theirs ? setViewingShared(theirs) : toast.error(trNow('That note no longer exists'))))
        .catch(() => toast.error(trNow('Couldn\'t open the note. Check your connection.')))
      return
    }
    setActiveNotebookId(notebook.id)
    setActiveSectionId(section.id)
    openPage(page, 'normal')
  }, [notebooks])

  // Lists only carry previews; load the full note before editing
  const openPage = async (page: Page, source: 'recent' | 'normal') => {
    setNavigationSource(source)
    setOpening(true)
    try {
      const full = await fetchPage(supabase, page.id)
      if (!full) { toast.error(tr('That note no longer exists')); await onRefresh(); return }
      setEditingPage({ ...page, ...full })
    } catch {
      // Offline, a note already opened here can still be read and edited
      if (page.content !== undefined) setEditingPage(page)
      else toast.error(tr('Couldn\'t open the note. Check your connection.'))
    } finally {
      setOpening(false)
    }
  }

  const togglePagePin = async (page: Page) => {
    const next = !page.pinned
    onPagePatched({ id: page.id, pinned: next })
    const { error } = await supabase.from('pages').update({ is_pinned: next }).eq('id', page.id)
    if (error) { onPagePatched({ id: page.id, pinned: !next }); toast.error(tr('Couldn\'t update the pin')); return }
    toast.success(next ? tr('Pinned to the top') : tr('Unpinned'))
  }

  // Open the "move to notebook" sheet for any note
  const startMove = (page: Page) => {
    for (const nb of visibleNotebooks) {
      const section = nb.sections.find(sec => sec.id === page.section_id)
      if (section) {
        setRecentPageAction({ page, section, notebook: nb })
        setMoveTargetNotebook(null)
        setMoveStep('pick-notebook')
        return
      }
    }
  }

  // Restore where the user was after a reload
  useEffect(() => {
    setActiveNotebookId(storageGet(ACTIVE_NOTEBOOK_KEY))
    setActiveSectionId(storageGet(ACTIVE_SECTION_KEY))
    // Old keys stored whole objects that went stale
    storageSet('active_notebook', null)
    storageSet('active_section', null)
  }, [])

  // Hide anything waiting to be deleted
  const visibleNotebooks = useMemo(
    () => notebooks
      .filter(nb => !hiddenIds.has(nb.id))
      .map(nb => ({
        ...nb,
        sections: (nb.sections ?? [])
          .filter(s => !hiddenIds.has(s.id))
          .map(s => ({ ...s, pages: (s.pages ?? []).filter(p => !hiddenIds.has(p.id)) })),
      })),
    [notebooks, hiddenIds]
  )

  const activeNotebook = visibleNotebooks.find(nb => nb.id === activeNotebookId) ?? null
  const activeSection = activeNotebook?.sections.find(s => s.id === activeSectionId) ?? null

  // Move pins saved in this browser to the account, once
  useEffect(() => {
    if (legacyPinsMigrated.current || notebooks.length === 0) return
    legacyPinsMigrated.current = true
    const raw = storageGet(LEGACY_PINNED_KEY)
    if (!raw) return
    let ids: string[] = []
    try { ids = JSON.parse(raw) } catch { storageSet(LEGACY_PINNED_KEY, null); return }
    const known = new Set(notebooks.map(nb => nb.id))
    ids = ids.filter(id => known.has(id)).slice(0, MAX_PINNED_NOTEBOOKS)
    if (ids.length === 0 || notebooks.some(nb => nb.pinned)) {
      storageSet(LEGACY_PINNED_KEY, null)
      return
    }
    void (async () => {
      const { error } = await supabase.from('notebooks').update({ pinned: true }).in('id', ids)
      if (error) return // keep the old pins until the database supports them
      storageSet(LEGACY_PINNED_KEY, null)
      await onRefresh()
    })()
  }, [notebooks, supabase, onRefresh])

  const handleSelectNotebook = (nb: Notebook) => {
    setActiveNotebookId(nb.id)
    storageSet(ACTIVE_NOTEBOOK_KEY, nb.id)
  }

  const handleSelectSection = (sect: Section) => {
    setActiveSectionId(sect.id)
    storageSet(ACTIVE_SECTION_KEY, sect.id)
  }

  const handleLeaveSection = () => {
    setActiveSectionId(null)
    storageSet(ACTIVE_SECTION_KEY, null)
  }

  const handleClearNavigation = () => {
    handleLeaveSection()
    setActiveNotebookId(null)
    storageSet(ACTIVE_NOTEBOOK_KEY, null)
  }

  const hide = (id: string) => setHiddenIds(prev => new Set(prev).add(id))
  const unhide = (id: string) => setHiddenIds(prev => {
    const next = new Set(prev)
    next.delete(id)
    return next
  })

  // Deleted straight away: the database keeps a copy in the Trash, which Undo takes back out
  const moveToTrash = async (table: DeletableTable, id: string, label: string) => {
    hide(id)
    const { error } = await supabase.from(table).delete().eq('id', id)
    if (error) {
      unhide(id)
      toast.error(tr('Failed to delete {toLowerCase}', { toLowerCase: label.toLowerCase() }))
      return
    }
    toast(tr('{label} moved to the Trash', { label }), {
      duration: UNDO_WINDOW_MS,
      action: {
        label: tr('Undo'),
        onClick: async () => {
          try {
            if (!(await restoreNote(supabase, id))) toast(tr('It was blank, so there was nothing to bring back'))
            await onRefresh()
          } catch {
            toast.error(tr('Couldn\'t bring it back. It is still in the Trash.'))
          }
        },
      },
    })
    await onRefresh()
    unhide(id)
  }

  // Before the trash migration: hide it now, and only delete it once the undo window has passed
  const deleteWithUndo = (table: DeletableTable, id: string, label: string) => {
    if (hasTrash) { void moveToTrash(table, id, label); return }
    hide(id)
    const timer = window.setTimeout(async () => {
      const { error } = await supabase.from(table).delete().eq('id', id)
      if (error) toast.error(tr('Failed to delete {toLowerCase}', { toLowerCase: label.toLowerCase() }))
      else await onRefresh()
      unhide(id)
    }, UNDO_WINDOW_MS)
    toast(tr('{label} deleted', { label: label }), {
      duration: UNDO_WINDOW_MS,
      action: {
        label: tr('Undo'),
        onClick: () => {
          window.clearTimeout(timer)
          unhide(id)
        },
      },
    })
  }

  // --- LOGIC FUNCTIONS ---
  const handleCreateSection = async () => {
    if (!newTitle.trim() || !activeNotebook) return
    setIsProcessing(true)
    try {
      const { error } = await supabase.from('sections').insert({
        notebook_id: activeNotebook.id, title: newTitle.trim()
      })
      if (error) throw error
      await onRefresh()
      toast.success(tr('Section created'))
      setIsAddingSection(false); setNewTitle('')
    } catch (err) { toast.error(err instanceof Error ? err.message : tr('Failed to create section')) }
    finally { setIsProcessing(false) }
  }

  const handleUpdateItem = async () => {
    if (!newTitle.trim() || !itemToRename) return
    setIsProcessing(true)
    const table = 'notebook_id' in itemToRename ? 'sections' : 'notebooks'
    try {
      const { error } = await supabase.from(table).update({ title: newTitle.trim() }).eq('id', itemToRename.id)
      if (error) throw error
      await onRefresh()
      toast.success(tr('Updated successfully'))
      setItemToRename(null); setNewTitle('')
    } catch { toast.error(tr('Update failed')) }
    finally { setIsProcessing(false) }
  }

  const handleDeleteNotebook = () => {
    if (!notebookToDelete) return
    deleteWithUndo('notebooks', notebookToDelete.id, trNow('Notebook'))
    setNotebookToDelete(null)
  }

  const handleDeleteSection = () => {
    if (!sectionToDelete) return
    deleteWithUndo('sections', sectionToDelete.id, trNow('Section'))
    setSectionToDelete(null)
  }

  const handleDeleteRecentPage = () => {
    if (!recentPageAction) return
    deleteWithUndo('pages', recentPageAction.page.id, trNow('Note'))
    setRecentPageAction(null)
  }

  const handleTogglePin = async (nb: Notebook) => {
    const pinnedCount = notebooks.filter(n => n.pinned).length
    if (!nb.pinned && pinnedCount >= MAX_PINNED_NOTEBOOKS) {
      toast.error(tr('You can pin up to {MAX_PINNED_NOTEBOOKS} notebooks', { MAX_PINNED_NOTEBOOKS: MAX_PINNED_NOTEBOOKS }))
      return
    }
    const { error } = await supabase.from('notebooks').update({ pinned: !nb.pinned }).eq('id', nb.id)
    if (error) { toast.error(tr('Failed to update pin')); return }
    await onRefresh()
  }

  const handleMovePageToSection = async (targetSection: Section) => {
    if (!recentPageAction) return
    setIsProcessing(true)
    try {
      const { error } = await supabase
        .from('pages')
        .update({ section_id: targetSection.id })
        .eq('id', recentPageAction.page.id)
      if (error) throw error
      toast.success(tr('Moved to "{title} › {title2}"', { title: tr(moveTargetNotebook?.title ?? ''), title2: tr(targetSection.title) }))
      setRecentPageAction(null)
      setMoveStep(null)
      setMoveTargetNotebook(null)
      await onRefresh()
    } catch {
      toast.error(tr('Failed to move note'))
    } finally {
      setIsProcessing(false)
    }
  }

  const handleQuickAddNote = async () => {
    if (isProcessing || !userId) return
    setIsProcessing(true)
    try {
      const newPage = await createQuickNote(supabase, userId)
      setNavigationSource('recent')
      setEditingPage(newPage)
      await onRefresh()
    } catch {
      toast.error(tr('Failed to create note'))
    } finally {
      setIsProcessing(false)
    }
  }

  const handleAddPage = async () => {
    if (!activeSection) return
    setIsProcessing(true)
    try {
      const { data: newPage, error } = await supabase.from('pages').insert({
        section_id: activeSection.id, title: '', content: ''
      }).select().single()
      if (error) throw error
      setNavigationSource('normal')
      setEditingPage(newPage as Page)
      await onRefresh()
    } catch {
      toast.error(tr('Failed to create page'))
    }
    finally { setIsProcessing(false) }
  }

  if (editingPage) {
    const closeEditor = () => {
      if (navigationSource === 'recent') {
        handleClearNavigation()
        setNavigationSource('normal')
      }
      setEditingPage(null)
    }

    const handleEditorBack = async ({ isEmpty }: { isEmpty: boolean }) => {
      const pageId = editingPage.id
      closeEditor()
      // Don't leave blank "Untitled" pages behind
      if (isEmpty) {
        // Unless something was written in it on another device
        const now = await fetchPage(supabase, pageId).catch(() => undefined)
        if (now === undefined || (now && (!isBlankNote(now) || /<img/i.test(now.content ?? '')))) { await onRefresh(); return }
        hide(pageId)
        const { error } = await supabase.from('pages').delete().eq('id', pageId)
        if (!error) await onRefresh()
        unhide(pageId)
      }
    }

    const handleEditorDeletePage = () => {
      deleteWithUndo('pages', editingPage.id, trNow('Note'))
      closeEditor()
    }

    return <ThoughtEditor
      key={editingPage.id}
      page={editingPage}
      onBack={handleEditorBack}
      onSaved={patch => { onPagePatched(patch); setEditingPage(prev => (prev && prev.id === patch.id ? { ...prev, ...patch } : prev)) }}
      onDeletePage={handleEditorDeletePage}
      canShare={!!partnerName}
      hasTrash={hasTrash}
      onListChanged={() => void onRefresh()}
      onMove={() => { const pageToMove = editingPage; setEditingPage(null); startMove(pageToMove) }}
    />
  }

  return (
    <div className="min-h-screen bg-white dark:bg-[#0f172a] max-w-2xl mx-auto flex flex-col font-poppins transition-colors duration-500 relative">
      <ThoughtBookHeader
        activeNotebook={activeNotebook}
        activeSection={activeSection}
        isProcessing={isProcessing}
        onBack={() => activeSection ? handleLeaveSection() : handleClearNavigation()}
        onAdd={() => activeSection ? handleAddPage() : (setIsAddingSection(true), setNewTitle(''))}
      />

      {!activeNotebook ? (
        <NotebookLibrary
          notebooks={visibleNotebooks}
          view={libraryView}
          onView={setLibraryView}
          onSelect={handleSelectNotebook}
          onAdd={() => setShowAddNotebook(true)}
          onQuickAdd={handleQuickAddNote}
          onOpenTrash={hasTrash ? () => setShowTrash(true) : undefined}
          onDelete={setNotebookToDelete}
          onRename={(nb) => { setItemToRename(nb); setNewTitle(nb.title); }}
          onTogglePin={handleTogglePin}
          onSelectPage={(page, section, notebook) => {
            // Navigate directly to the page editor from recent view
            handleSelectNotebook(notebook)
            handleSelectSection(section)
            void openPage(page, 'recent')
          }}
          sharedWithMe={sharedWithMe}
          partnerName={partnerName}
          onOpenShared={setViewingShared}
          onPageActions={(page, section, notebook) => {
            setRecentPageAction({ page, section, notebook })
            setMoveStep(null)
            setMoveTargetNotebook(null)
          }}
        />
      ) : !activeSection ? (
        <SectionList
          notebook={activeNotebook}
          onSelect={handleSelectSection}
          onDeleteSection={setSectionToDelete}
          onRenameSection={(s) => { setItemToRename(s); setNewTitle(s.title); }}
        />
      ) : (
        <PageList
          section={activeSection}
          onSelect={(page) => void openPage(page, 'normal')}
          onDeletePage={(page) => deleteWithUndo('pages', page.id, trNow('Note'))}
          onTogglePin={togglePagePin}
          onMovePage={startMove}
        />
      )}

      {opening && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-white/40 dark:bg-black/30">
          <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-violet-600" />
        </div>
      )}

      {showTrash && <TrashView onClose={() => setShowTrash(false)} onRestored={onRefresh} />}

      {viewingShared && (
        <SharedNoteViewer page={viewingShared} partnerName={partnerName ?? 'Your partner'} onClose={() => setViewingShared(null)} />
      )}

      {/* ── Menu of a recent note ── */}
      {recentPageAction && !moveStep && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 backdrop-blur-sm" onClick={() => setRecentPageAction(null)}>
          <div className="w-full max-w-lg bg-white dark:bg-zinc-950 rounded-t-[32px] border-t border-border p-5 pb-10 space-y-3 animate-in slide-in-from-bottom duration-300" onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-muted rounded-full mx-auto mb-1" />
            <p className="text-base font-semibold text-slate-800 dark:text-slate-100 text-center truncate px-4">
              {recentPageAction.page.title || tr('Untitled')}
            </p>
            <button
              onClick={() => { const pg = recentPageAction.page; setRecentPageAction(null); void togglePagePin(pg) }}
              className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-900 hover:bg-violet-50 dark:hover:bg-violet-950/40 transition-colors text-left"
            >
              <div className="w-9 h-9 rounded-xl bg-violet-100 dark:bg-violet-900/30 flex items-center justify-center shrink-0">
                {recentPageAction.page.pinned ? <PinOff className="w-4 h-4 text-violet-600 dark:text-violet-400" /> : <Pin className="w-4 h-4 text-violet-600 dark:text-violet-400" />}
              </div>
              <span className="font-semibold text-[15px] text-slate-800 dark:text-white flex-1">{recentPageAction.page.pinned ? tr('Unpin') : tr('Pin to top')}</span>
            </button>
            <button
              onClick={() => setMoveStep('pick-notebook')}
              className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-900 hover:bg-violet-50 dark:hover:bg-violet-950/40 transition-colors text-left"
            >
              <div className="w-9 h-9 rounded-xl bg-violet-100 dark:bg-violet-900/30 flex items-center justify-center shrink-0">
                <FolderInput className="w-4 h-4 text-violet-600 dark:text-violet-400" />
              </div>
              <span className="font-semibold text-[15px] text-slate-800 dark:text-white flex-1">{tr('Move to notebook…')}</span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
            <button
              onClick={handleDeleteRecentPage}
              className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-900 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors text-left"
            >
              <div className="w-9 h-9 rounded-xl bg-red-100 dark:bg-red-900/30 flex items-center justify-center shrink-0">
                <Trash2 className="w-4 h-4 text-red-500" />
              </div>
              <span className="font-semibold text-[15px] text-red-600 dark:text-red-400 flex-1">{tr('Delete note')}</span>
            </button>
            <button onClick={() => setRecentPageAction(null)} className="w-full py-3 rounded-2xl text-sm font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-zinc-900 transition-colors">
              {tr('Cancel')}
            </button>
          </div>
        </div>
      )}

      {/* ── Move: pick notebook ── */}
      {recentPageAction && moveStep === 'pick-notebook' && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 backdrop-blur-sm" onClick={() => { setMoveStep(null); setRecentPageAction(null) }}>
          <div className="w-full max-w-lg bg-white dark:bg-zinc-950 rounded-t-[32px] border-t border-border p-5 pb-10 space-y-2 animate-in slide-in-from-bottom duration-300 max-h-[70dvh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-muted rounded-full mx-auto mb-1 shrink-0" />
            <div className="flex items-center gap-2 px-1 shrink-0">
              <button onClick={() => setMoveStep(null)} className="p-1 rounded-full hover:bg-muted transition">
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
              <p className="text-base font-semibold text-slate-800 dark:text-slate-100">{tr('Choose notebook')}</p>
            </div>
            <div className="overflow-y-auto flex-1 space-y-1 pt-1">
              {visibleNotebooks.map(nb => (
                <button
                  key={nb.id}
                  onClick={() => { setMoveTargetNotebook(nb); setMoveStep('pick-section') }}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-2xl hover:bg-slate-50 dark:hover:bg-zinc-900 transition-colors text-left"
                >
                  <span className="text-xl">{nb.emoji || '📓'}</span>
                  <span className="flex-1 font-semibold text-[15px] text-slate-800 dark:text-white truncate">{tr(nb.title)}</span>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Move: pick section ── */}
      {recentPageAction && moveStep === 'pick-section' && moveTargetNotebook && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 backdrop-blur-sm" onClick={() => { setMoveStep(null); setRecentPageAction(null) }}>
          <div className="w-full max-w-lg bg-white dark:bg-zinc-950 rounded-t-[32px] border-t border-border p-5 pb-10 space-y-2 animate-in slide-in-from-bottom duration-300 max-h-[70dvh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-muted rounded-full mx-auto mb-1 shrink-0" />
            <div className="flex items-center gap-2 px-1 shrink-0">
              <button onClick={() => setMoveStep('pick-notebook')} className="p-1 rounded-full hover:bg-muted transition">
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
              <p className="text-base font-semibold text-slate-800 dark:text-slate-100 truncate">
                {tr('{emoji} {title} — pick section', { emoji: moveTargetNotebook.emoji, title: tr(moveTargetNotebook.title) })}
              </p>
            </div>
            <div className="overflow-y-auto flex-1 space-y-1 pt-1">
              {(moveTargetNotebook.sections ?? []).length === 0 && (
                <p className="text-sm text-center text-slate-400 py-8">{tr('No sections in this notebook.')}</p>
              )}
              {(moveTargetNotebook.sections ?? []).map(sec => (
                <button
                  key={sec.id}
                  onClick={() => handleMovePageToSection(sec)}
                  disabled={isProcessing}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-2xl hover:bg-violet-50 dark:hover:bg-violet-950/40 transition-colors text-left disabled:opacity-50"
                >
                  <div className="w-2 h-2 rounded-full bg-violet-500 shrink-0" />
                  <span className="flex-1 font-semibold text-[15px] text-slate-800 dark:text-white truncate">{tr(sec.title)}</span>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <Dialog open={!!notebookToDelete} onOpenChange={() => setNotebookToDelete(null)}>
        <DialogContent className="max-w-[340px] rounded-[32px] p-8 text-center bg-white dark:bg-slate-950 border-none shadow-2xl">
          <div className="w-16 h-16 bg-red-50 dark:bg-red-900/20 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="text-red-500 w-8 h-8" />
          </div>
          <DialogTitle className="text-xl font-semibold dark:text-white">{tr('Delete Notebook?')}</DialogTitle>
          <DialogDescription className="text-slate-500 mt-2">{hasTrash
            ? tr('“{title}” and everything in it will stay in the Trash for 30 days.', { title: notebookToDelete ? tr(notebookToDelete.title) : '' })
            : tr('"{title}" and everything in it will be deleted. You can undo for a few seconds.', { title: notebookToDelete?.title })}</DialogDescription>
          <DialogFooter className="flex gap-2 mt-6 sm:justify-center">
            <Button variant="ghost" onClick={() => setNotebookToDelete(null)} className="rounded-full flex-1">{tr('Cancel')}</Button>
            <Button variant="destructive" onClick={handleDeleteNotebook} className="rounded-full flex-1">{tr('Delete')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!sectionToDelete} onOpenChange={() => setSectionToDelete(null)}>
        <DialogContent className="max-w-[340px] rounded-[32px] p-8 text-center bg-white dark:bg-slate-950 border-none shadow-2xl">
          <div className="w-16 h-16 bg-red-50 dark:bg-red-900/20 rounded-full flex items-center justify-center mx-auto mb-4">
            <Trash2 className="text-red-500 w-8 h-8" />
          </div>
          <DialogTitle className="text-xl font-semibold dark:text-white">{tr('Delete Section?')}</DialogTitle>
          <DialogDescription className="text-slate-500 mt-2">{hasTrash ? tr('It will stay in the Trash for 30 days, with the notes inside.') : tr('All pages inside will be deleted. You can undo for a few seconds.')}</DialogDescription>
          <div className="flex gap-2 mt-6">
            <Button variant="ghost" onClick={() => setSectionToDelete(null)} className="rounded-full flex-1">{tr('Cancel')}</Button>
            <Button variant="destructive" onClick={handleDeleteSection} className="rounded-full flex-1">{tr('Delete')}</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!itemToRename} onOpenChange={() => setItemToRename(null)}>
        <DialogContent className="max-w-[340px] rounded-[32px] bg-white dark:bg-slate-950 p-8 border-none shadow-2xl">
          <DialogHeader><DialogTitle className="text-xl font-semibold text-center dark:text-white tracking-tight">{tr('Rename')}</DialogTitle></DialogHeader>
          <div className="flex flex-col items-center space-y-6 pt-2">
            <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} className="h-12 rounded-2xl bg-slate-50 dark:bg-slate-900 border-none text-center font-medium dark:text-white" autoFocus onKeyDown={(e) => e.key === 'Enter' && handleUpdateItem()} />
            <Button className="w-full rounded-full h-11 bg-[#7719aa] dark:bg-[#7c3aed]" onClick={handleUpdateItem} disabled={isProcessing}>{tr('Save Changes')}</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isAddingSection} onOpenChange={setIsAddingSection}>
        <DialogContent className="max-w-[340px] rounded-[32px] bg-white dark:bg-slate-950 p-8 border-none shadow-2xl">
          <DialogHeader><DialogTitle className="text-xl font-semibold text-center dark:text-white tracking-tight">{tr('New Section')}</DialogTitle></DialogHeader>
          <div className="flex flex-col items-center space-y-6 pt-2">
            <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} className="h-12 rounded-2xl bg-slate-50 dark:bg-slate-900 border-none text-center font-medium dark:text-white" autoFocus onKeyDown={(e) => e.key === 'Enter' && handleCreateSection()} />
            <Button className="w-full rounded-full h-11 bg-[#7719aa] dark:bg-[#7c3aed]" onClick={handleCreateSection} disabled={isProcessing}>{tr('Create')}</Button>
          </div>
        </DialogContent>
      </Dialog>

      <AddNotebookDialog open={showAddNotebook} onOpenChange={setShowAddNotebook} userId={userId} onCreated={onRefresh} />
    </div>
  )
}
