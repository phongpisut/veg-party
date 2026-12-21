import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Burst, Button, GameBox } from './ui'
import { MAX_ROUNDS, STALE_MS, targetOf } from '../guessGame'
import type { GuessGame, Me, Seat } from '../types'
import { t, tx } from '../i18n'

type Act = (act: string, data?: Record<string, unknown>) => void

const RING_COLORS = ['#17608c', '#b8440d', '#1c7a45', '#b01e3c', '#7a4bb5', '#0f7f7a', '#c28500', '#c2417e']
const HOLD_SECONDS = 1.4

// Press and hold to confirm, so a stray tap can't end your game.
function HoldButton({ onDone, children }: { onDone: () => void; children: React.ReactNode }) {
  const [holding, setHolding] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const start = () => {
    if (timer.current) return
    setHolding(true)
    timer.current = setTimeout(() => {
      stop()
      onDone()
    }, HOLD_SECONDS * 1000)
  }
  const stop = () => {
    clearTimeout(timer.current)
    timer.current = undefined
    setHolding(false)
  }
  useEffect(() => stop, [])
  return (
    <motion.button
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && start()}
      onKeyUp={stop}
      onContextMenu={(e) => e.preventDefault()}
      animate={holding ? { scale: 0.96, x: [0, -2, 2, -2, 0] } : { scale: 1, x: 0 }}
      transition={holding ? { x: { repeat: Infinity, duration: 0.25 } } : {}}
      className="btn btn-leaf relative !min-h-[3.4rem] flex-1 touch-none select-none overflow-hidden whitespace-nowrap !px-3 sm:flex-none sm:!px-7 sm:text-xl"
    >
      <motion.span
        className="absolute inset-0 origin-left bg-[color:var(--leaf-edge)]"
        initial={false}
        animate={{ scaleX: holding ? 1 : 0 }}
        transition={{ duration: holding ? HOLD_SECONDS : 0.25, ease: 'linear' }}
      />
      <span className="relative">{holding ? t('Keep holding…') : children}</span>
    </motion.button>
  )
}

// Seats go around a rounded-rectangle table: a row along the top and bottom, the
// rest down the sides. Every seat gets its own cell, so nothing overlaps, and the
// table grows taller instead of tighter. Spots start bottom-center, clockwise.
function seatSpots(n: number, maxCols: number): { spots: { x: number; row: number }[]; rows: number } {
  const sides = n < 3 ? 0 : Math.max(1, Math.ceil((n - 2 * maxCols) / 2))
  const rest = n - 2 * sides
  let bottom = Math.ceil(rest / 2)
  // an odd bottom row has a true middle seat for you
  if (rest > 1 && bottom % 2 === 0 && rest - bottom + 1 <= maxCols) bottom--
  const top = rest - bottom
  const rows = Math.max(1, sides) + 2
  const edge = 50 / maxCols
  const across = (count: number, row: number) => Array.from({ length: count }, (_, i) => ({ x: ((i + 0.5) / count) * 100, row }))
  const down = (x: number) => Array.from({ length: sides }, (_, i) => ({ x, row: i + 1 }))
  const front = across(bottom, rows - 1).reverse()
  const mid = Math.floor(bottom / 2)
  return {
    spots: [...front.slice(mid), ...down(edge).reverse(), ...across(top, 0), ...down(100 - edge), ...front.slice(0, mid)],
    rows,
  }
}

const WIDE = '(min-width: 640px)'
const useWide = () =>
  useSyncExternalStore(
    (cb) => {
      const mq = matchMedia(WIDE)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => matchMedia(WIDE).matches,
  )

function SeatView({
  seat,
  index,
  x,
  top,
  width,
  height,
  game,
  meId,
}: {
  seat: Seat
  index: number
  x: number
  top: number
  width: number
  height: number
  game: GuessGame
  meId: string
}) {
  const isMe = seat.id === meId
  const solved = game.solved.includes(seat.id)
  const active = game.phase === 'playing' && game.seats[game.current]?.id === seat.id
  const secret = game.names[seat.id]
  const revealed = game.phase === 'done' || solved || !isMe
  const wroteTheirs = game.phase === 'writing' && !!game.names[targetOf(game, seat.id)?.id ?? '']

  return (
    <motion.div
      data-seat
      className="absolute flex flex-col justify-end px-0.5"
      style={{ x: '-50%', width: `${width}%`, height, zIndex: active ? 20 : 10 }}
      initial={{ opacity: 0, left: `${x}%`, top }}
      animate={{ opacity: 1, left: `${x}%`, top }}
      exit={{ opacity: 0, scale: 0.5 }}
      transition={{ type: 'spring', stiffness: 160, damping: 20 }}
    >
      {/* drop into the chair */}
      <motion.div
        className="flex flex-col items-center"
        initial={{ y: -80, scale: 0.6, rotate: -20 }}
        animate={{ y: 0, scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 12 }}
      >
      {/* the name card on their forehead */}
      <AnimatePresence>
        {secret !== undefined && (
          <motion.div
            initial={{ rotateY: 90, y: 10, opacity: 0 }}
            animate={{ rotateY: 0, y: 0, opacity: 1, rotate: index % 2 ? 2 : -2 }}
            transition={{ type: 'spring', stiffness: 200, damping: 14, delay: 0.05 * index }}
            title={revealed ? secret : undefined}
            className={`mb-1 line-clamp-2 max-w-full break-words rounded-md px-1 py-0.5 text-center text-xs font-bold tracking-tight leading-[1.05rem] sm:px-2 sm:text-sm sm:leading-[1.2rem] ${
              solved
                ? 'bg-leaf text-white shadow-[0_2px_0_var(--leaf-edge)]'
                : 'bg-corn text-[#2a1b00] shadow-[0_2px_0_var(--corn-edge)]'
            }`}
          >
            {revealed ? secret : '???'}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="relative">
        {active && (
          <>
            {/* pulsing spotlight; transform-only so it stays cheap on phones */}
            <motion.span
              className="absolute -inset-1.5 rounded-full bg-corn"
              animate={{ scale: [1, 1.12, 1] }}
              transition={{ repeat: Infinity, duration: 1.2, ease: 'easeInOut' }}
            />
            <motion.span
              className="absolute -left-3.5 top-0 z-10 text-lg sm:-left-6"
              animate={{ y: [0, -5, 0] }}
              transition={{ repeat: Infinity, duration: 0.8 }}
            >
              🎤
            </motion.span>
          </>
        )}
        {/* chair back */}
        <div className="absolute -bottom-2 left-1/2 h-7 w-10 sm:h-8 sm:w-14 -translate-x-1/2 rounded-t-xl bg-[color:var(--walnut)]" />
        <motion.div
          className="token relative h-12 w-12 border-[3.5px] text-[1.6rem] sm:h-16 sm:w-16 sm:border-[4.5px] sm:text-4xl"
          style={{ borderColor: isMe ? 'var(--corn-edge)' : RING_COLORS[index % RING_COLORS.length] }}
          animate={active ? { y: [0, -4, 0] } : { y: 0 }}
          transition={active ? { repeat: Infinity, duration: 0.9 } : {}}
        >
          {seat.emoji}
          {solved && (
            <motion.span
              initial={{ scale: 0, rotate: -90 }}
              animate={{ scale: 1, rotate: 0 }}
              className="absolute -right-1 -top-1 text-xl"
            >
              {game.solved.indexOf(seat.id) === 0 ? '👑' : '✅'}
            </motion.span>
          )}
          {wroteTheirs && (
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -right-1 -top-1 text-lg">
              ✍️
            </motion.span>
          )}
        </motion.div>
      </div>
      <span
        className={`relative mt-1 max-w-full truncate rounded-md px-1 text-xs font-bold tracking-tight leading-[1.2rem] sm:mt-1.5 sm:px-2.5 sm:text-sm sm:leading-6 ${
          isMe ? 'bg-corn text-[#2a1b00]' : 'bg-night text-white ring-1 ring-white/25'
        }`}
      >
        {seat.name}
        {isMe && <span className="max-sm:sr-only"> {t('(you)')}</span>}
      </span>
      </motion.div>
    </motion.div>
  )
}

function RoundsStepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center gap-2 font-bold">
      <span className="mr-1">{t('Rounds')}</span>
      <Button tone="plain" className="btn-square" disabled={value <= 1} onClick={() => onChange(value - 1)} aria-label={t('Fewer rounds')}>
        −
      </Button>
      <motion.span key={value} initial={{ scale: 1.6 }} animate={{ scale: 1 }} className="w-8 text-center text-2xl font-extrabold tabular-nums">
        {value}
      </motion.span>
      <Button tone="plain" className="btn-square" disabled={value >= MAX_ROUNDS} onClick={() => onChange(value + 1)} aria-label={t('More rounds')}>
        +
      </Button>
    </div>
  )
}

export default function GuessWho({ game, me, onAct }: { game: GuessGame | null; me: Me; onAct: Act }) {
  const [rounds, setRounds] = useState(3)
  const [draft, setDraft] = useState('')
  const [burst, setBurst] = useState(0)
  const wide = useWide()

  // confetti when someone (live) guesses right
  const solvedCount = game?.solved.length ?? 0
  const prevSolved = useRef(solvedCount)
  useEffect(() => {
    if (game && solvedCount > prevSolved.current && Date.now() - game.lastTs < 5000) setBurst((b) => b + 1)
    prevSolved.current = solvedCount
  }, [solvedCount])

  const status = game && game.phase !== 'lobby' && (
    <motion.span key={`${game.phase}-${game.round}`} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="chip">
      {game.phase === 'writing' && t('Writing names')}
      {game.phase === 'playing' && t('Round {n} / {total}', { n: game.round, total: game.rounds })}
      {game.phase === 'done' && t('Game over')}
    </motion.span>
  )
  const box = { lid: 'plum', icon: '🕵️', title: t('Who Am I?'), status } as const

  if (!game) {
    return (
      <GameBox {...box}>
        <p>
          {t(
            "Write a secret name for the player on your left. You can see everyone's name except your own, so ask yes/no questions on your turn to work out who you are.",
          )}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-4">
          <RoundsStepper value={rounds} onChange={setRounds} />
          <Button
            disabled={!me.name}
            onClick={() => onAct('create', { gameId: `${me.id.slice(0, 8)}-${Date.now()}`, rounds, hostName: me.name })}
          >
            {t('Set up the table')}
          </Button>
        </div>
      </GameBox>
    )
  }

  const isHost = game.hostId === me.id
  const mySeatIdx = game.seats.findIndex((s) => s.id === me.id)
  const seated = mySeatIdx >= 0
  const n = game.seats.length
  // rotate the table so you always sit at the bottom
  const cols = wide ? 5 : 4
  const { spots, rows } = seatSpots(n, n <= 8 ? 3 : cols)
  const rowH = wide ? 154 : 124 // tallest seat: two-line note, avatar, name
  const spotOf = (i: number) => spots[(i - Math.max(0, mySeatIdx) + n) % n]
  const current = game.seats[game.current]
  const myTurn = game.phase === 'playing' && current?.id === me.id
  const target = seated ? targetOf(game, me.id) : null
  const iWrote = !!(target && game.names[target.id])
  const stale = Date.now() - game.lastTs > STALE_MS

  function submitName(e: FormEvent) {
    e.preventDefault()
    if (target && draft.trim()) {
      onAct('name', { target: target.id, name: draft.trim() })
      setDraft('')
    }
  }

  const ranking = [...game.solved, ...game.seats.map((s) => s.id).filter((id) => !game.solved.includes(id))]

  return (
    <GameBox {...box}>
      {/* the table */}
      <div className="relative mx-auto max-w-xl max-sm:-mx-2.5" style={{ height: n ? rows * rowH : 180 }}>
        <div
          className="absolute rounded-[48px] border-[9px] border-[color:var(--walnut)] bg-[color:var(--plum)] shadow-[0_6px_0_var(--walnut-edge)] outline outline-[1.5px] outline-offset-[-17px] outline-[rgba(255,196,46,0.55)] sm:border-[12px] sm:outline-offset-[-21px]"
          style={{ inset: n ? `${rowH * 0.7}px ${50 / cols}%` : `0 ${50 / cols}% 6px` }}
        />
        <div
          className="absolute grid place-items-center text-center font-bold leading-tight text-white sm:text-xl"
          style={{ inset: n ? `${rowH}px ${100 / cols}%` : 0 }}
        >
          <AnimatePresence mode="wait">
            <motion.div key={`${game.phase}-${game.turn}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              {game.phase === 'lobby' && (n ? t('{n} seated · waiting for {name}', { n, name: game.hostName }) : t('Pull up a chair!'))}
              {game.phase === 'writing' && t('{n} / {total} names written', { n: Object.keys(game.names).length, total: n })}
              {game.phase === 'playing' && current && (
                <>
                  <div className="mb-1 text-3xl sm:text-4xl">{current.emoji}</div>
                  {current.id === me.id ? (
                    <span className="font-display text-2xl font-normal leading-tight sm:text-3xl">{t('Your turn, ask away!')}</span>
                  ) : (
                    <>
                      {t('{name} is asking…', { name: current.name })}
                      {/* in full here, since notes on small seats can be cut short */}
                      <span
                        className={`font-display mt-1.5 block font-normal leading-tight text-corn [overflow-wrap:anywhere] sm:text-3xl ${
                          game.names[current.id]?.length > 12 ? 'text-lg' : 'text-2xl'
                        }`}
                      >
                        {game.names[current.id]}
                      </span>
                    </>
                  )}
                </>
              )}
              {game.phase === 'done' && t('Names revealed!')}
            </motion.div>
          </AnimatePresence>
        </div>
        <AnimatePresence>
          {game.seats.map((s, i) => (
            <SeatView
              key={s.id}
              seat={s}
              index={i}
              x={spotOf(i).x}
              top={spotOf(i).row * rowH}
              width={100 / cols}
              height={rowH}
              game={game}
              meId={me.id}
            />
          ))}
        </AnimatePresence>
        <AnimatePresence>{burst > 0 && <Burst key={burst} />}</AnimatePresence>
      </div>

      {/* controls */}
      <div className={`mt-4 flex flex-col items-center gap-3 ${myTurn ? 'sticky bottom-3 z-30' : ''}`}>
        {game.phase === 'lobby' && (
          <>
            <div className="flex flex-wrap justify-center gap-3">
              {seated ? (
                <Button tone="plain" onClick={() => onAct('stand')}>
                  {t('Stand up')}
                </Button>
              ) : (
                <Button disabled={!me.name} onClick={() => onAct('sit', { name: me.name, emoji: me.emoji })}>
                  {t('Sit down')}
                </Button>
              )}
              {isHost && (
                <Button disabled={n < 2} onClick={() => onAct('start', { seats: game.seats })}>
                  {t('Start ({n})', { n })}
                </Button>
              )}
            </div>
            {isHost ? (
              <RoundsStepper value={game.rounds} onChange={(r) => onAct('config', { rounds: r })} />
            ) : (
              <p className="text-soft">{t('{n} rounds, hosted by {name}', { n: game.rounds, name: game.hostName })}</p>
            )}
          </>
        )}

        {game.phase === 'writing' &&
          (target && !iWrote ? (
            <motion.form initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} onSubmit={submitName} className="w-full max-w-md text-center">
              <p className="text-lg">
                {tx('Write a secret name for {name}', { name: <b className="whitespace-nowrap">{target.emoji} {target.name}</b> })}
              </p>
              <div className="mt-2 flex gap-2">
                <input
                  autoFocus
                  value={draft}
                  maxLength={40}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={t('e.g. Taylor Swift')}
                  className="field min-w-0 flex-1 px-4"
                />
                <Button disabled={!draft.trim()}>{t('Stick it on')}</Button>
              </div>
            </motion.form>
          ) : (
            <p className="text-soft">{seated ? t('Done! Waiting for the others to write…') : t('Players are writing names…')}</p>
          ))}

        {game.phase === 'playing' &&
          (myTurn ? (
            // stays in reach at the bottom of the screen on a tall table
            <div className="flex justify-center gap-3 w-full rounded-2xl bg-card p-2 sm:w-auto">
              <Button
                tone="plain"
                onClick={() => onAct('end_turn', { turn: game.turn })}
                className="!min-h-[3.4rem] flex-1 whitespace-nowrap !px-3 sm:flex-none sm:!px-7 sm:text-xl"
              >
                {t('End turn')}
              </Button>
              <HoldButton onDone={() => onAct('solved', { turn: game.turn })}>{t('Hold: I got it!')}</HoldButton>
            </div>
          ) : (
            <div className="text-center text-soft">
              {seated && game.solved.includes(me.id) && (
                <p className="mb-1">
                  {tx('You were {name}. Nice one!', { name: <b className="text-ink">{game.names[me.id]}</b> })}
                </p>
              )}
              {isHost && (
                <button onClick={() => onAct('end_turn', { turn: game.turn })} className="link">
                  {t("Skip {name}'s turn", { name: current?.name ?? '' })}
                </button>
              )}
            </div>
          ))}

        {game.phase === 'done' && (
          <div className="w-full max-w-md space-y-2">
            {ranking.map((id, i) => {
              const s = game.seats.find((x) => x.id === id)!
              const won = game.solved.includes(id)
              return (
                <motion.div
                  key={id}
                  initial={{ x: -30, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  transition={{ delay: i * 0.1 }}
                  className={`tray flex items-center gap-3 px-3 py-2 ${i === 0 && won ? 'ring-2 ring-[color:var(--corn-edge)]' : ''}`}
                >
                  <span className="w-7 shrink-0 text-center text-xl font-extrabold">{won ? ['🥇', '🥈', '🥉'][i] ?? i + 1 : '–'}</span>
                  <span className="token h-9 w-9 text-xl">{s.emoji}</span>
                  <div className="min-w-0 leading-snug [overflow-wrap:anywhere]">
                    <div className="font-bold">{s.name}</div>
                    <div className="text-soft">{tx('was {name}', { name: <b className="text-ink">{game.names[id]}</b> })}</div>
                  </div>
                  {won && <span className="ml-auto shrink-0 text-sm text-soft">{t('round {n}', { n: game.solvedRound[id] })}</span>}
                </motion.div>
              )
            })}
          </div>
        )}

        {(isHost || stale || game.phase === 'done') && (
          <div className="flex items-center gap-3">
            {game.phase === 'done' && (
              <Button onClick={() => onAct('create', { gameId: `${me.id.slice(0, 8)}-${Date.now()}`, rounds: game.rounds, hostName: me.name })}>
                {t('Play again')}
              </Button>
            )}
            <button onClick={() => onAct('close')} className="link">
              {t('Close table')}
            </button>
          </div>
        )}
      </div>
    </GameBox>
  )
}
