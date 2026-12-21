import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Button } from './ui'
import { publish, on as onNostr } from '../nostr'
import { isoDate, monthCells, monthName, weekdays } from '../dates'
import type { NoteMap } from '../types'
import { t } from '../i18n'

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

const loadNotes = (): NoteMap => JSON.parse(localStorage.getItem('drp_notes') || '{}')

export default function Calendar() {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const [view, setView] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const [selected, setSelected] = useState<Date>(today)
  const [notes, setNotes] = useState<NoteMap>(loadNotes)
  const [edited, setEdited] = useState<string | null>(null) // null = untouched, so friends' notes show up live
  const [saved, setSaved] = useState(false)

  // persist to localStorage whenever notes change
  useEffect(() => {
    localStorage.setItem('drp_notes', JSON.stringify(notes))
  }, [notes])

  // sync notes over Nostr: last-write-wins by event timestamp
  useEffect(() => {
    const off = onNostr('note_set', (ev) => {
      const { date, text } = ev.body
      const ts = ev.body.ts / 1000 || ev.created_at
      setNotes((prev) => {
        const cur = prev[date]
        if (cur && ts < cur.ts) return prev // incoming is older, keep mine
        // a deleted note stays as an empty one, so an older copy arriving late can't bring it back
        return { ...prev, [date]: { text, ts } }
      })
    })
    return off
  }, [])

  const selKey = isoDate(selected)
  const selText = notes[selKey]?.text || ''
  const draft = edited ?? selText

  function openDay(d: Date) {
    setSelected(d)
    setEdited(null)
    setSaved(false)
  }

  function saveNote(value: string) {
    // never below the note it replaces, whose writer's clock may be ahead of ours
    const ts = Math.max(Date.now(), (notes[selKey]?.ts ?? 0) * 1000 + 1)
    publish('note_set', { date: selKey, text: value.trim(), ts })
    setEdited(null)
    setSaved(true)
  }

  const year = view.getFullYear()
  const month = view.getMonth()
  const cells = monthCells(year, month)

  const shim = (dir: number) => setView(new Date(year, month + dir, 1))

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="text-2xl">{t('Party calendar')}</h2>
        <span className="text-sm text-soft">{t('Notes are shared with the room')}</span>
      </div>

      <div className="mt-3 flex items-center justify-between">
        <Button tone="plain" className="btn-square" onClick={() => shim(-1)} aria-label={t('Previous month')}>
          ‹
        </Button>
        <div className="text-xl font-extrabold" aria-live="polite">
          {monthName(month)} {year}
        </div>
        <Button tone="plain" className="btn-square" onClick={() => shim(1)} aria-label={t('Next month')}>
          ›
        </Button>
      </div>

      <div className="mt-2 grid grid-cols-7 gap-1 text-center text-sm font-bold text-soft">
        {weekdays().map((w) => (
          <div key={w}>{w}</div>
        ))}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`${year}-${month}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
          className="mt-1 grid auto-rows-[2.75rem] grid-cols-7 gap-1"
        >
          {cells.map((d, i) => {
            if (!d) return <div key={'b' + i} />
            const k = isoDate(d)
            return (
              <button
                key={k}
                onClick={() => openDay(d)}
                aria-pressed={sameDay(d, selected)}
                aria-label={`${d.getDate()} ${monthName(month)} ${year}${notes[k]?.text ? t(', has a note') : ''}`}
                className={`day ${sameDay(d, today) ? 'day-today' : ''}`}
              >
                {d.getDate()}
                {notes[k]?.text && <span data-note className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-beet" />}
              </button>
            )
          })}
        </motion.div>
      </AnimatePresence>

      <div className="tray mt-4 p-3">
        <label className="block font-bold">
          {selected.getDate()} {monthName(selected.getMonth())} {selected.getFullYear()}
          <textarea
            value={draft}
            onChange={(e) => {
              setEdited(e.target.value)
              setSaved(false)
            }}
            rows={2}
            placeholder={t('Write a note for this day')}
            className="field mt-1.5 w-full resize-none px-3 py-2"
          />
        </label>
        <div className="mt-2 flex items-center gap-2">
          <span className="mr-auto whitespace-nowrap text-sm text-soft">{saved ? t('✓ Saved') : draft !== selText ? t('Not saved yet') : ''}</span>
          {selText && (
            <Button tone="plain" onClick={() => saveNote('')}>
              {t('Delete')}
            </Button>
          )}
          <Button onClick={() => saveNote(draft)}>{t('Save')}</Button>
        </div>
      </div>
    </div>
  )
}
