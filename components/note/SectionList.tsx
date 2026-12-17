'use client'

import { useTranslation } from '@/contexts/TranslationContext'
import { useState } from 'react'
import { MoreVertical, Trash2, Search, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import type { Notebook, Section } from './types'

type SectionListProps = {
  notebook: Notebook
  onSelect: (section: Section) => void
  onDeleteSection: (section: Section) => void
  onRenameSection: (section: Section) => void
}

export function SectionList({ notebook, onSelect, onDeleteSection, onRenameSection }: SectionListProps) {
  const { tr } = useTranslation()
  const [searchQuery, setSearchQuery] = useState('')

  const filteredSections = notebook.sections?.filter(s =>
    s.title.toLowerCase().includes(searchQuery.toLowerCase())
  ) || []

  return (
    <main className="flex-grow overflow-y-auto flex flex-col font-poppins">
      <div className="px-4 pb-2 pt-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input 
            placeholder={tr('Search sections...')} 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 border-none text-base md:text-base text-slate-700 dark:text-slate-200"
          />
        </div>
      </div>

      <div className="px-2 pb-20">
        {filteredSections.map(s => (
          <div key={s.id} className="px-2 border-b border-slate-100 dark:border-slate-800 flex items-center">
            <button onClick={() => onSelect(s)} className="min-h-[68px] min-w-0 flex-1 px-2 py-3 text-left active:bg-slate-50 dark:active:bg-slate-900">
              <span className="block truncate text-[17px] font-semibold text-slate-900 dark:text-slate-100">{tr(s.title)}</span>
              <span className="mt-0.5 block text-sm text-slate-600 dark:text-slate-400">{tr('{n} {n:note|notes}', { n: s.pages?.length || 0 })}</span>
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={tr('Options for {title}', { title: tr(s.title) })} className="h-11 w-11 shrink-0 text-slate-500 dark:text-slate-400">
                  <MoreVertical size={20} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="rounded-2xl p-2 min-w-[150px] shadow-2xl bg-white dark:bg-slate-900 border-none font-poppins">
                <DropdownMenuItem 
                  onClick={() => onRenameSection(s)} 
                  className="rounded-xl font-medium text-[15px] py-3 cursor-pointer"
                >
                  <Pencil size={14} className="mr-2" />{' '}{tr('Rename')}
                </DropdownMenuItem>
                <DropdownMenuItem 
                  onClick={() => onDeleteSection(s)} 
                  className="rounded-xl font-medium text-[15px] py-3 text-red-500 cursor-pointer"
                >
                  <Trash2 size={14} className="mr-2" />{' '}{tr('Delete')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ))}
      </div>
    </main>
  )
}
