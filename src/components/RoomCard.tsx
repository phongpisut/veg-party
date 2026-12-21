import { useRef, useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import { Button } from './ui'
import DateSheet from './DateSheet'
import InviteQr from './InviteQr'
import { ROOM, inviteLink, goToRoom, createRoom, cleanSuffix, makeRoom } from '../nostr'
import { isoDate } from '../dates'
import { t } from '../i18n'

const [ROOM_DATE, ROOM_LETTERS] = ROOM.split('#')

export default function RoomCard() {
  const [copied, setCopied] = useState<'' | 'code' | 'link'>('')
  const [date, setDate] = useState(() => isoDate(new Date()))
  const [letters, setLetters] = useState('')
  const lettersInput = useRef<HTMLInputElement>(null)
  const code = makeRoom(date, letters)

  async function copy(what: 'code' | 'link') {
    try {
      await navigator.clipboard.writeText(what === 'code' ? ROOM : inviteLink())
      setCopied(what)
      setTimeout(() => setCopied(''), 1600)
    } catch {
      window.prompt(t('Copy this:'), what === 'code' ? ROOM : inviteLink())
    }
  }

  function join(e: FormEvent) {
    e.preventDefault()
    goToRoom(code)
  }

  return (
    <section className="box">
      <button onClick={() => copy('code')} title={t('Copy the room code')} className="ticket-stub block w-full text-left">
        <span className="flex items-baseline justify-between gap-2">
          <span className="font-display text-xl">{t('Room code')}</span>
          <span className="text-sm font-bold">{copied === 'code' ? t('Copied!') : t('Tap to copy')}</span>
        </span>
        <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 pb-1">
          <span className="whitespace-nowrap text-[1.45rem] font-extrabold tabular-nums">{ROOM_DATE}</span>
          <span className="text-2xl font-bold">#</span>
          <span className="flex gap-1.5">
            {ROOM_LETTERS.split('').map((ch, i) => (
              <motion.span
                key={i}
                initial={{ y: -20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 400, damping: 15, delay: i * 0.06 }}
                className="letter-tile font-display"
              >
                {ch}
              </motion.span>
            ))}
          </span>
        </span>
      </button>
      <div className="ticket-tear" />

      <div className="p-4 sm:p-5">
        <div className="grid grid-cols-2 gap-3">
          <Button onClick={() => copy('link')} className="!px-2">
            {copied === 'link' ? t('Copied!') : t('🔗 Copy link')}
          </Button>
          <InviteQr />
        </div>

        <details className="group mt-2">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-bold [&::-webkit-details-marker]:hidden">
            {t('Join another room')}
            <span aria-hidden className="text-2xl transition-transform group-open:rotate-180">
              ▾
            </span>
          </summary>
          <form onSubmit={join} className="pt-1">
            <p className="text-sm text-soft">{t("Enter a friend's code, or make up your own.")}</p>
            <div className="mt-2 flex items-center gap-2">
              <DateSheet
                value={date}
                onChange={(iso) => {
                  setDate(iso)
                  lettersInput.current?.focus()
                }}
              />
              <span className="text-xl font-bold text-soft">#</span>
              <input
                ref={lettersInput}
                value={letters}
                onChange={(e) => setLetters(cleanSuffix(e.target.value))}
                maxLength={3}
                placeholder="VEG"
                autoCapitalize="characters"
                autoComplete="off"
                aria-label={t('Room letters, up to 3')}
                className="field w-[4.5rem] px-1 text-center uppercase"
              />
            </div>
            <Button disabled={!code || code === ROOM} className="mt-3 w-full">
              {code === ROOM ? t('You are here') : t('Go to room')}
            </Button>
          </form>
          <button onClick={createRoom} className="link mt-1 w-full">
            {t('Start a new room')}
          </button>
        </details>
      </div>
    </section>
  )
}
