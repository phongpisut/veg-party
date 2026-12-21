import { useRef, useState } from 'react'
import Sheet from './Sheet'
import { Button } from './ui'
import { isoDate, monthCells, monthName, weekdays } from '../dates'
import { t } from '../i18n'

const fromIso = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const daysFromNow = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return isoDate(d)
}

// Date field that opens a month grid with thumb-sized days in a bottom sheet.
export default function DateSheet({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [view, setView] = useState(() => fromIso(value))
  const year = view.getFullYear()
  const month = view.getMonth()
  const today = daysFromNow(0)
  const close = () => dialog.current?.close()

  function open() {
    setView(fromIso(value))
    dialog.current?.showModal()
  }
  function pick(iso: string) {
    close()
    onChange(iso)
  }

  return (
    <>
      <button type="button" onClick={open} aria-haspopup="dialog" aria-label={t('Room date {date}, change', { date: value.split('-').reverse().join('-') })} className="field min-w-0 flex-1 whitespace-nowrap px-2 text-left tabular-nums">
        📅 {value.split('-').reverse().join('-')}
      </button>
      <Sheet ref={dialog} label={t('Pick the room date')}>
        <div className="flex items-center justify-between">
          <Button type="button" tone="plain" className="btn-square" onClick={() => setView(new Date(year, month - 1, 1))} aria-label={t('Previous month')}>
            ‹
          </Button>
          <h2 className="whitespace-nowrap text-xl sm:text-2xl" aria-live="polite">
            {monthName(month)} {year}
          </h2>
          <Button type="button" tone="plain" className="btn-square" onClick={() => setView(new Date(year, month + 1, 1))} aria-label={t('Next month')}>
            ›
          </Button>
        </div>
        <div className="mt-3 grid grid-cols-7 gap-1 text-center text-sm font-bold text-soft">
          {weekdays().map((w) => (
            <div key={w}>{w}</div>
          ))}
        </div>
        {/* always six weeks tall, so the sheet doesn't jump between months */}
        <div className="mt-1 grid min-h-[17.25rem] auto-rows-[2.75rem] grid-cols-7 gap-1">
          {monthCells(year, month).map((d, i) => {
            if (!d) return <div key={i} />
            const iso = isoDate(d)
            return (
              <button
                key={iso}
                type="button"
                onClick={() => pick(iso)}
                aria-pressed={iso === value}
                aria-label={`${d.getDate()} ${monthName(month)} ${year}`}
                className={`day ${iso === today ? 'day-today' : ''}`}
              >
                {d.getDate()}
              </button>
            )
          })}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-lg">
          <Button type="button" tone="plain" className="!px-1" onClick={() => pick(today)}>
            {t('Today')}
          </Button>
          <Button type="button" tone="plain" className="!px-1" onClick={() => pick(daysFromNow(1))}>
            {t('Tomorrow')}
          </Button>
          <Button type="button" tone="plain" className="!px-1" onClick={close}>
            {t('Cancel')}
          </Button>
        </div>
      </Sheet>
    </>
  )
}
