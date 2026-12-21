import { useState, type FormEvent } from 'react'
import { Button, EMOJIS, PIECES } from './ui'
import { t } from '../i18n'

/** Name and piece: used to join, and to change them later. */
export default function ProfileForm({
  start,
  submitLabel,
  onSubmit,
  onEmoji,
}: {
  start?: { name: string; emoji: string }
  submitLabel: string
  onSubmit: (name: string, emoji: string) => void
  onEmoji?: (emoji: string) => void
}) {
  const [name, setName] = useState(start?.name ?? '')
  const [emoji, setEmoji] = useState(start?.emoji ?? EMOJIS[0])
  const [tab, setTab] = useState(() => Math.max(0, PIECES.findIndex((g) => g.emojis.includes(emoji)))) // opens on the piece in use
  const same = !!start && name.trim() === start.name && emoji === start.emoji

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (name.trim() && !same) onSubmit(name.trim(), emoji)
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <label className="block font-bold">
        {t('Your name')}
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('e.g. Sunny')}
          maxLength={20}
          autoComplete="off"
          enterKeyHint="done"
          className="field mt-1.5 w-full px-4"
        />
      </label>
      <fieldset>
        <legend className="font-bold">{t('Pick your piece')}</legend>
        <div role="tablist" className="mt-2 grid grid-cols-2 gap-2 min-[400px]:grid-cols-4">
          {PIECES.map((g, i) => (
            <button
              key={g.label}
              type="button"
              role="tab"
              aria-selected={tab === i}
              onClick={() => setTab(i)}
              className={`flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-1 text-[0.9375rem] font-bold ${
                tab === i ? 'bg-ink text-card' : 'bg-inset hover:bg-line'
              }`}
            >
              <span className="min-[400px]:hidden">{g.icon}</span>
              {t(g.label)}
            </button>
          ))}
        </div>
        <div role="tabpanel" aria-label={t(PIECES[tab].label)} className="mt-3 grid grid-cols-4 gap-2 min-[400px]:grid-cols-8">
          {PIECES[tab].emojis.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => {
                setEmoji(em)
                onEmoji?.(em)
              }}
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
      <Button disabled={!name.trim() || same} className="w-full">
        {submitLabel}
      </Button>
    </form>
  )
}
