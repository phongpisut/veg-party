import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Button } from './ui'
import LangToggle from './LangToggle'
import { t } from '../i18n'

/** A game that takes over the screen. Stays mounted while closed, so half-done input survives a trip back. */
export function FullPage({
  open,
  title,
  tone = '',
  scrollKey,
  onClose,
  children,
}: {
  open: boolean
  title: string
  tone?: string
  scrollKey: string // back to the top whenever this changes
  onClose: () => void
  children: ReactNode
}) {
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    scroller.current?.scrollTo(0, 0) // braces matter: newer browsers return a promise here, which React would call as cleanup
  }, [open, scrollKey])
  return (
    <div data-page={open || undefined} className={`full-page ${tone} ${open ? '' : 'hidden'}`} role="dialog" aria-modal="true" aria-label={title}>
      <header className="on-table flex shrink-0 items-center gap-2 px-3 py-2.5 text-[color:var(--on-table)] sm:px-5">
        <Button tone="table" onClick={onClose} className="!px-3">
          ‹ {t('Go back')}
        </Button>
        <h1 className="mx-auto min-w-0 text-balance text-center text-xl leading-tight sm:text-3xl">{title}</h1>
        <LangToggle />
      </header>
      <div ref={scroller} className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden overscroll-contain">
        {children}
      </div>
    </div>
  )
}

/** Controls that stay in reach at the bottom of a full page. */
export const Bar = ({ children }: { children: ReactNode }) => (
  <div className="page-bar">
    <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-center gap-x-4 gap-y-2">{children}</div>
  </div>
)

export interface Notice {
  id: string // dismissing one hides it until the id changes
  icon: string
  text: string
  label: string
  onOpen: () => void
}

/** Tells people on the main page that something is happening in a full-screen game. */
export function Notices({ items }: { items: (Notice | null)[] }) {
  const [dismissed, setDismissed] = useState<string[]>([])
  return (
    <div className="pointer-events-none fixed inset-x-3 top-3 z-40 flex flex-col items-center gap-3" role="status">
      <AnimatePresence>
        {items.map(
          (n) =>
            n &&
            !dismissed.includes(n.id) && (
              <motion.div key={n.id} initial={{ y: -120 }} animate={{ y: 0 }} exit={{ y: -160 }} transition={{ type: 'spring', stiffness: 260, damping: 22 }} className="notice">
                <span className="text-3xl leading-none">{n.icon}</span>
                <span className="min-w-0 flex-1 font-bold leading-snug">{n.text}</span>
                <Button tone="leaf" onClick={n.onOpen} className="!px-3.5">
                  {n.label}
                </Button>
                <button onClick={() => setDismissed([...dismissed, n.id])} aria-label={t('Dismiss')} className="-mr-1 grid h-11 w-8 place-items-center text-2xl font-bold">
                  ×
                </button>
              </motion.div>
            ),
        )}
      </AnimatePresence>
    </div>
  )
}
