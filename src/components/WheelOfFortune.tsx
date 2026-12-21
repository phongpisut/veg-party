import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Button, GameBox } from './ui'
import { MAX_COUNT, MAX_PRIZES, randomWheelColor } from '../gameState'
import type { WheelGame, WheelItem } from '../types'
import { t, tMaybe, tx } from '../i18n'

const GONE = '#8b857d'

export default function WheelOfFortune({
  wheel,
  onSetItems,
  onSpin,
}: {
  wheel: WheelGame
  onSetItems: (items: WheelItem[]) => void
  onSpin: () => void
}) {
  const { items, slots, spins, rotation } = wheel
  const n = Math.max(1, slots.length)
  const last = spins[spins.length - 1] || null
  // Spins that happened after this client connected (live) animate and get a
  // delayed reveal; historical spins replayed on connect just sit at the final
  // resting position so a newly-joined player never sees an unrelated spin.
  const lastLive = last ? !!last.live : false

  const REVEAL_MS = 2300
  const [revealed, setRevealed] = useState(false)
  useEffect(() => {
    if (!last) return
    if (!lastLive) {
      setRevealed(true)
      return
    }
    setRevealed(false)
    const timer = setTimeout(() => setRevealed(true), REVEAL_MS)
    return () => clearTimeout(timer)
  }, [last?.id, lastLive])

  const spinning = lastLive && last && !revealed
  // while it turns, the counts must not give the result away
  const left = spinning && last.before.length === items.length ? last.before : wheel.left
  const limited = items.some((it) => it.count)
  const empty = !spinning && left.every((v) => v <= 0)
  const lastLeft = last && last.before[last.index] - 1

  // ---- item customization (shared with every client via onSetItems) ----
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<WheelItem[]>(items)
  useEffect(() => {
    if (!editing) setDraft(items)
  }, [items, editing])

  function updateItem(idx: number, patch: Partial<WheelItem>) {
    setDraft((d) => d.map((it, i) => (i === idx ? { ...it, ...patch } : it)))
  }
  function removeItem(idx: number) {
    setDraft((d) => (d.length > 2 ? d.filter((_, i) => i !== idx) : d))
  }
  function addItem() {
    setDraft((d) => [...d, { label: '✨ New', color: randomWheelColor() }])
  }
  function saveItems() {
    onSetItems(draft)
    setEditing(false)
  }

  const cone = `conic-gradient(${slots
    .map((slot, i) => `${left[slot] > 0 ? items[slot].color : GONE} ${(i / n) * 360}deg ${((i + 1) / n) * 360}deg`)
    .join(',')})`

  return (
    <GameBox
      lid="pumpkin"
      icon="🎡"
      title={t('Wheel of Fortune')}
      status={
        <button onClick={() => setEditing((e) => !e)} aria-expanded={editing} className="chip min-h-10">
          {editing ? t('Close') : t('Edit')}
        </button>
      }
    >
      <div className="flex flex-col items-center">
        <div className="relative">
          <svg viewBox="0 0 40 46" className="pointer-events-none absolute -top-2 left-1/2 z-20 w-9 -translate-x-1/2" aria-hidden>
            <path d="M4 3h32a2 2 0 0 1 2 3L22 42a2 2 0 0 1-4 0L2 6a2 2 0 0 1 2-3z" fill="#b01e3c" stroke="#fff" strokeWidth="3" />
          </svg>
          {/* walnut rim stays still while the disc turns, so only one layer moves */}
          <div className="rounded-full border-[12px] border-[color:var(--walnut)] shadow-[0_7px_0_var(--walnut-edge)]">
            <motion.div
              className="relative h-[min(17rem,72vw)] w-[min(17rem,72vw)] rounded-full border-4 border-corn"
              style={{ background: cone }}
              animate={{ rotate: rotation }}
              transition={lastLive ? { type: 'spring', stiffness: 45, damping: 14 } : { duration: 0 }}
            >
              {slots.map((slot, i) => {
                const s = items[slot]
                const deg = (i / n) * 360
                const rad = ((deg + 180 / n) * Math.PI) / 180
                return (
                  <div key={i}>
                    {n > 1 && <span className="absolute bottom-1/2 left-1/2 h-1/2 w-[3px] origin-bottom bg-white" style={{ marginLeft: -1.5, transform: `rotate(${deg}deg)` }} />}
                    <span
                      className={`absolute flex flex-col items-center gap-0.5 leading-none ${left[slot] > 0 ? '' : 'opacity-40'} ${n > 12 ? 'text-xl' : 'text-3xl'}`}
                      style={{
                        left: `${50 + 35 * Math.sin(rad)}%`,
                        top: `${50 - 35 * Math.cos(rad)}%`,
                        transform: `translate(-50%, -50%) rotate(${deg + 180 / n}deg)`,
                      }}
                    >
                      {s.label.split(' ')[0]}
                      {s.count && <b className="rounded-full bg-night px-1.5 py-0.5 text-xs leading-none text-white">×{left[slot]}</b>}
                    </span>
                  </div>
                )
              })}
              <span className="absolute left-1/2 top-1/2 h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white bg-corn" />
            </motion.div>
          </div>
        </div>

        <div className="mt-6 grid min-h-[4rem] place-items-center text-center" aria-live="polite">
          {spinning ? (
            <p className="text-lg">
              {tx('Spinning for {name}…', { name: <b>{last!.name}</b> })}
            </p>
          ) : revealed && last ? (
            <div>
              <p className="font-display text-3xl leading-tight">{tMaybe(last.prize)}</p>
              <p className="text-soft">
                {tx('for {name}', { name: <b className="text-ink">{last.name}</b> })} {last.emoji}
                {Number.isFinite(lastLeft) && (lastLeft ? t(', {n} left', { n: lastLeft }) : t(', and that was the last one!'))}
              </p>
            </div>
          ) : (
            <p className="text-soft">{t('Spin it, and everyone sees the same result.')}</p>
          )}
        </div>

        {empty ? (
          <Button tone="leaf" onClick={() => onSetItems(items)} className="mt-3 w-full !min-h-[3.4rem] text-xl sm:w-auto sm:!px-10">
            {t('All won! Refill the wheel')}
          </Button>
        ) : (
          <Button onClick={onSpin} disabled={!!spinning} className="mt-3 w-full !min-h-[3.4rem] text-xl sm:w-auto sm:!px-10">
            {t('Spin the wheel')}
          </Button>
        )}
      </div>

      {limited && !editing && (
        <div className="tray mt-5 p-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-lg">{t('Prizes left')}</h3>
            {!empty && !spinning && items.some((it, i) => it.count && left[i] < it.count) && (
              <button onClick={() => onSetItems(items)} className="link">
                {t('Refill')}
              </button>
            )}
          </div>
          <ul className="mt-1 grid gap-x-6 min-[420px]:grid-cols-2">
            {items.map((it, i) => (
              <li key={i} className={`flex items-center gap-2 py-1 ${left[i] > 0 ? '' : 'text-soft'}`}>
                <span className="h-4 w-4 shrink-0 rounded-full border-2 border-night" style={{ background: left[i] > 0 ? it.color : GONE }} />
                <span className={`truncate font-bold ${left[i] > 0 ? '' : 'line-through'}`}>{tMaybe(it.label)}</span>
                <span className="ml-auto shrink-0 tabular-nums">{!it.count ? t('No limit') : left[i] > 0 ? t('{n} of {total}', { n: left[i], total: it.count }) : t('All won')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {editing && (
        <div className="tray mt-5 p-3">
          <p className="text-soft">
            {t('Start each prize with an emoji. Set how many there are, and it leaves the wheel once they’re all won. Empty means no limit.')}
          </p>
          <div className="mt-3 flex justify-between pr-[3.4rem] font-bold" aria-hidden>
            <span>{t('Prize')}</span>
            <span>{t('How many')}</span>
          </div>
          <div className="mt-1 space-y-2">
            {draft.map((it, i) => (
              <div key={i} className="flex items-center gap-1.5 sm:gap-2">
                <input
                  type="color"
                  value={it.color}
                  onChange={(e) => updateItem(i, { color: e.target.value })}
                  aria-label={t('Colour of {name}', { name: tMaybe(it.label) })}
                  className="field w-10 shrink-0 cursor-pointer p-1 sm:w-12"
                />
                <input
                  value={tMaybe(it.label)}
                  onChange={(e) => updateItem(i, { label: e.target.value })}
                  aria-label={t('Prize {n}', { n: i + 1 })}
                  className="field min-w-0 flex-1 px-2.5 max-[359px]:px-1.5"
                  placeholder={t('🎁 Gift')}
                  maxLength={40}
                />
                <input
                  value={it.count ?? ''}
                  onChange={(e) => {
                    const count = Number(e.target.value.replace(/\D/g, ''))
                    updateItem(i, { count: count ? Math.min(MAX_COUNT, count) : undefined })
                  }}
                  inputMode="numeric"
                  aria-label={t('How many of {name}, empty for no limit', { name: tMaybe(it.label) })}
                  className="field w-14 shrink-0 px-1 max-[359px]:w-11 text-center font-bold"
                  placeholder="∞"
                />
                <Button
                  tone="plain"
                  className="btn-square shrink-0"
                  onClick={() => removeItem(i)}
                  disabled={draft.length <= 2}
                  title={draft.length <= 2 ? t('Keep at least 2 prizes') : t('Remove')}
                  aria-label={t('Remove {name}', { name: tMaybe(it.label) })}
                >
                  ×
                </Button>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button tone="plain" onClick={addItem} disabled={draft.length >= MAX_PRIZES} className="mr-auto max-sm:w-full">
              {t('Add prize')}
            </Button>
            <Button tone="plain" onClick={() => setEditing(false)} className="max-sm:flex-1">
              {t('Cancel')}
            </Button>
            <Button onClick={saveItems} className="max-sm:flex-1">{t('Save')}</Button>
          </div>
          {limited && <p className="mt-2 text-sm text-soft">{t('Saving also refills every prize.')}</p>}
        </div>
      )}

      {spins.length > 0 && (
        <div className="tray mt-5 p-3">
          <h3 className="text-lg">{t('Past spins')}</h3>
          <ul className="mt-1 max-h-40 overflow-y-auto">
            {/* the live spin stays out of the list until the wheel stops */}
            {(spinning ? spins.slice(0, -1) : spins).slice().reverse().map((s) => (
              <li key={s.id} className="flex items-center gap-2 py-1">
                <span className="text-xl">{s.emoji}</span>
                <span className="truncate font-bold">{s.name}</span>
                <span className="ml-auto shrink-0">{tMaybe(s.prize)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </GameBox>
  )
}
