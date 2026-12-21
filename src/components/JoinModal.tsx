import { useState } from 'react'
import { motion } from 'framer-motion'
import { EMOJIS } from './ui'
import ProfileForm from './ProfileForm'
import LangToggle from './LangToggle'
import { t } from '../i18n'

export default function JoinModal({ onSubmit }: { onSubmit: (name: string, emoji: string) => void }) {
  const [emoji, setEmoji] = useState(EMOJIS[0])

  return (
    <motion.div className="fixed inset-0 z-50 overflow-y-auto bg-[rgba(3,12,9,0.8)]" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <div className="grid min-h-full place-items-center p-4">
        <motion.div initial={{ scale: 0.94, y: 20 }} animate={{ scale: 1, y: 0 }} className="box lid-plum w-full max-w-md">
          <header className="box-lid">
            <span className="token my-1 h-14 w-14 text-3xl" aria-hidden>
              {emoji}
            </span>
            <div>
              <h2 className="text-3xl leading-none">Party Tools</h2>
              <p className="mt-1.5">{t('Play together, live')}</p>
            </div>
            <LangToggle className="ml-auto" />
          </header>
          <div className="p-5 sm:p-6">
            <ProfileForm submitLabel={t('Join the Party')} onSubmit={onSubmit} onEmoji={setEmoji} />
          </div>
        </motion.div>
      </div>
    </motion.div>
  )
}
