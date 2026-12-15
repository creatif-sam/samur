'use client';

import { useTranslation } from '@/contexts/TranslationContext'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import ReadingList from '@/components/read/ReadingList';
import LibraryFeed from '@/components/library/LibraryFeed';
import Create from '@/components/create/Create';
import { JSX, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { BookOpen, Rss, Sparkles } from 'lucide-react';

// The same tab bar as the Spirit page (app/protected/posts)
const triggerClass = 'gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold hover:text-foreground';

const TABS = ['read', 'feed', 'creative'] as const;
type TabKey = (typeof TABS)[number];

// ?tab=create (also ?tab=creative) opens that tab, e.g. from the work log reminder
function tabFromParam(param: string | null): TabKey {
  if (param === 'create') return 'creative';
  if (param === 'quiz') return 'feed'; // old links to the removed Quiz tab
  return TABS.includes(param as TabKey) ? (param as TabKey) : 'read';
}

export default function LibraryTabs(): JSX.Element {
  const { tr } = useTranslation()
  const requested = useSearchParams().get('tab');
  const [tab, setTab] = useState<TabKey>(() => tabFromParam(requested));
  // Follow the link when it changes while the Library is already open
  useEffect(() => { setTab(tabFromParam(requested)); }, [requested]);

  return (
    <Tabs value={tab} onValueChange={v => setTab(v as TabKey)} className="w-full transition-colors duration-300">
      <TabsList className="grid h-auto w-full grid-cols-3 gap-1 rounded-2xl bg-muted/50 p-1">
        <TabsTrigger value="read" className={triggerClass}>
          <BookOpen className="w-3.5 h-3.5" />
          {tr('Read')}
        </TabsTrigger>

        <TabsTrigger value="feed" className={triggerClass}>
          <Rss className="w-3.5 h-3.5" />
          {tr('Feed')}
        </TabsTrigger>

        <TabsTrigger value="creative" className={triggerClass}>
          <Sparkles className="w-3.5 h-3.5" />
          {tr('Create')}
        </TabsTrigger>
      </TabsList>

      {/* Spacing the content below the tabs */}
      <div className="mt-6">
        <TabsContent value="read" className="animate-in fade-in slide-in-from-bottom-2 duration-300 outline-none">
          <ReadingList />
        </TabsContent>

        <TabsContent value="feed" className="animate-in fade-in slide-in-from-bottom-2 duration-300 outline-none">
          <LibraryFeed />
        </TabsContent>

        <TabsContent value="creative" className="animate-in fade-in slide-in-from-bottom-2 duration-300 outline-none">
          <Create />
        </TabsContent>
      </div>
    </Tabs>
  );
}