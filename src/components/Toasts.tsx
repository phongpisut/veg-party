import { AnimatePresence, motion } from 'framer-motion'
import type { Toast } from '../types'
import { tx } from '../i18n'

export default function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-24 z-40 flex flex-col items-center gap-3 sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-24 sm:items-end" role="status">
      <AnimatePresence>
        {/* only the newest two, so a crowd arriving at once can't cover the game */}
        {toasts.slice(-2).map(({ id, user, was }) => (
          <motion.div
            key={id}
            initial={{ x: 80, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 80, opacity: 0 }}
            className="box flex items-center gap-2.5 py-2 pl-2 pr-5"
          >
            <span className="token h-9 w-9 text-xl">{user.emoji}</span>
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {was ? tx('{old} is now {name}', { old: was, name: <b>{user.name}</b> }) : tx('{name} joined the party', { name: <b>{user.name}</b> })}
            </span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
