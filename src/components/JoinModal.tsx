import { useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import { Button, EMOJIS } from './ui'
import LangToggle from './LangToggle'
import { t } from '../i18n'

export default function JoinModal({ onSubmit }: { onSubmit: (name: string, emoji: string) => void }) {
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('🦆')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    onSubmit(name.trim(), emoji)
  }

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
          <form onSubmit={submit} className="space-y-5 p-5 sm:p-6">
            <label className="block font-bold">
              {t('Your name')}
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('e.g. Sunny')}
                maxLength={20}
                className="field mt-1.5 w-full px-4"
              />
            </label>
            <fieldset>
              <legend className="font-bold">{t('Pick your piece')}</legend>
              <div className="mt-2 grid grid-cols-4 gap-2 min-[400px]:grid-cols-8">
                {EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setEmoji(em)}
                    aria-pressed={emoji === em}
                    className={`grid h-11 place-items-center rounded-xl text-2xl ${
                      emoji === em ? 'bg-corn shadow-[0_3px_0_var(--corn-edge)]' : 'bg-inset hover:bg-line'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </fieldset>
            <Button disabled={!name.trim()} className="w-full">
              {t('Join the Party')}
            </Button>
          </form>
        </motion.div>
      </div>
    </motion.div>
  )
}
