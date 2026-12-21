import { AnimatePresence, motion } from 'framer-motion'
import { myPubkey } from '../nostr'
import type { User } from '../types'
import { t } from '../i18n'

export default function OnlineUsers({ users }: { users: Map<string, User> }) {
  const list = [...users.values()]
  return (
    <section className="box p-4 sm:p-5">
      <h2 className="text-xl">{t('Online · {n}', { n: list.length })}</h2>
      {list.length === 0 && <p className="mt-2 text-soft">{t('Nobody here yet. Send the invite link!')}</p>}
      <ul className="mt-3 flex flex-wrap gap-2">
        <AnimatePresence initial={false}>
          {list.map((u) => (
            <motion.li
              key={u.id}
              layout
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={{ type: 'spring', stiffness: 300, damping: 22 }}
              className="flex max-w-full items-center gap-2 rounded-full bg-inset py-1.5 pl-1.5 pr-3.5"
            >
              <span className="token h-8 w-8 text-lg">{u.emoji}</span>
              <span className="truncate font-bold">{u.name}</span>
              {u.id === myPubkey && <span className="text-sm text-soft">{t('you')}</span>}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </section>
  )
}
