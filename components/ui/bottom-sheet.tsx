'use client'

import type { ReactNode } from 'react'
import { Dialog, DialogContent } from '@/components/ui/dialog'

// Rises from the bottom on a phone and sits in the middle on a computer. Render it only while
// open, and give it a DialogTitle and DialogDescription. It has no close button of its own.
export function BottomSheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <Dialog open onOpenChange={o => { if (!o) onClose() }}>
      <DialogContent
        showCloseButton={false}
        // Focus the sheet itself, not its first button
        onOpenAutoFocus={e => { e.preventDefault(); (e.currentTarget as HTMLElement).focus() }}
        className="bottom-0 left-0 top-auto w-full max-w-none translate-x-0 translate-y-0 gap-5 rounded-b-none rounded-t-[28px] border-x-0 border-b-0 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] max-h-[85dvh] data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[28px] sm:border sm:p-6 [&>*]:min-w-0"
      >
        {children}
      </DialogContent>
    </Dialog>
  )
}
