import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Button, GameBox } from './ui'
import Duck, { GOOSE, duckLooks, type Look } from './Duck'
import { EVENTS, MAX_DUCKS, TRACK, positionAt, simulate, type EventKind, type RaceSim } from '../duckRace'
import type { Race, Me } from '../types'
import '../race.css'
import { getLang, t, tMaybe, tx, type Key } from '../i18n'

const VIEW = 36 // track units visible at once; the camera follows the leaders
const PAD = 21 // units of ground before the start line

// how each event looks: face, legs, and up to two props (positions are in race.css)
const ACT: Record<EventKind, { mood: string; legs: string; a?: string; b?: string }> = {
  trip: { mood: 'dizzy', legs: 'stop', a: '💫' },
  shot: { mood: 'dizzy', legs: 'stop', a: '💥', b: '🪶' },
  ufo: { mood: 'wide', legs: 'flap', a: '🛸', b: '' },
  offtrack: { mood: 'wide', legs: 'fast', a: '🌵' },
  butterfly: { mood: 'happy', legs: 'slow', a: '🦋' },
  bread: { mood: 'happy', legs: 'stop', a: '🍞' },
  selfie: { mood: 'happy', legs: 'stop', a: '🤳', b: '' },
  nap: { mood: 'sleep', legs: 'stop', a: '💤' },
  wrongway: { mood: 'happy', legs: 'run', a: '❓' },
  police: { mood: 'wide', legs: 'stop', a: '🚓', b: '🚨' },
  tornado: { mood: 'dizzy', legs: 'flap', a: '🌪️' },
  banana: { mood: 'wide', legs: 'stop', a: '🍌' },
  rocket: { mood: 'wide', legs: 'flap', a: '🚀', b: '🔥' },
  chili: { mood: 'wide', legs: 'fast', a: '🔥', b: '💨' },
  goose: { mood: 'wide', legs: 'fast', a: '💢' },
  lightning: { mood: 'wide', legs: 'fast', a: '⚡', b: '💨' },
  golden: { mood: 'happy', legs: 'fast', a: '✨', b: '' },
  hole: { mood: 'wide', legs: 'fast', a: '', b: '' },
}

const ordinal = (i: number) => getLang() === 'th' ? `ที่ ${i + 1}` : `${i + 1}${['st', 'nd', 'rd'][i] ?? 'th'}`

// Photo finishes play in slow motion. Real seconds in, race seconds out.
const SLOW = 0.35
function slowMo(sim: RaceSim) {
  const won = sim.times[sim.order[0]]
  const tight = sim.times[sim.order[1]] - won < 0.45
  const from = won - 0.7
  const len = tight ? 0.9 : 0
  const extra = len / SLOW - len
  return {
    from,
    until: from + len / SLOW,
    tight,
    total: sim.duration + extra,
    at: (real: number) => (real < from ? real : real < from + len / SLOW ? from + (real - from) * SLOW : real - extra),
  }
}

export default function DuckRace({
  race,
  me,
  crowd,
  onLineUp,
  onStart,
}: {
  race: Race
  me: Me
  crowd: string[]
  onLineUp: (names: string[]) => void
  onStart: () => void
}) {
  const isHost = race.hostId === me.id
  const [editing, setEditing] = useState('')
  const [doneSeed, setDoneSeed] = useState('')
  const names = editing.split(',').map((n) => n.trim().slice(0, 24)).filter(Boolean).slice(0, MAX_DUCKS)
  const looks = useMemo(() => duckLooks(race.names.length, race.raceId ?? ''), [race.raceId, race.names.length])
  const sim = useMemo(() => (race.seed && !race.mismatch ? simulate(race.names.length, race.seed) : null), [race.seed, race.names.length, race.mismatch])
  const over = race.status === 'racing' && doneSeed === race.seed

  const status = race.status === 'lobby' ? t('{n} ducks', { n: race.names.length }) : over ? t('Race over') : race.status === 'racing' ? t('Live') : null

  return (
    <GameBox lid="pond" icon={<span className="inline-block -scale-x-100">🦆</span>} title={t('Duck Race')} status={status && <span className="chip">{status}</span>}>
      {race.status === 'idle' && (
        <div className="space-y-3">
          <p>
            {t('Name 2 to {max} ducks, separated by commas. Then pray: there are UFOs, naps, speeding tickets and one very angry goose.', {
              max: MAX_DUCKS,
            })}
          </p>
          <input
            value={editing}
            onChange={(e) => setEditing(e.target.value)}
            aria-label={t('Duck names, separated by commas')}
            className="field w-full px-4"
            placeholder={t('Quacky, Splash, Waddle')}
          />
          <Button onClick={() => onLineUp(names)} disabled={names.length < 2}>
            {t('Line up the ducks')}
          </Button>
        </div>
      )}

      {race.status === 'lobby' && (
        <>
          <ul className="grid grid-cols-2 gap-3 min-[420px]:grid-cols-3 sm:grid-cols-4">
            {race.names.map((name, i) => (
              <motion.li
                key={i}
                initial={{ y: 24, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 16, delay: i * 0.06 }}
                className="tray flex min-w-0 flex-col items-center px-2 pb-2.5 pt-3"
              >
                <Duck look={looks[i]} className="w-[5.5rem]" />
                <span className="mt-1.5 max-w-full truncate font-bold">{name}</span>
              </motion.li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {isHost ? (
              <>
                <Button tone="leaf" onClick={onStart} className="!min-h-[3.4rem] text-xl max-sm:w-full sm:!px-10">
                  {t('Start the race')}
                </Button>
                <button onClick={() => onLineUp([])} className="link">
                  {t('Change ducks')}
                </button>
              </>
            ) : (
              <p className="text-soft">
                {tx('Waiting for {name} to start…', { name: <b className="text-ink">{race.hostName}</b> })}
              </p>
            )}
          </div>
        </>
      )}

      {race.mismatch && (
        <div className="space-y-3">
          <p>
            {tx('A race is on, but you and {name} have different versions of this page open. Refresh both to watch the same race.', {
              name: <b>{race.hostName}</b>,
            })}
          </p>
          <Button onClick={() => location.reload()}>{t('Refresh')}</Button>
        </div>
      )}

      {race.status === 'racing' && sim && (
        <Track key={race.seed} names={race.names} looks={looks} sim={sim} startAt={race.startAt} crowd={crowd} onDone={() => setDoneSeed(race.seed)} />
      )}

      {over && sim && (
        <Result names={race.names} looks={looks} sim={sim}>
          {isHost && (
            <div className="mt-5 grid grid-cols-2 gap-3">
              <Button onClick={onStart} className="!px-2">
                {t('Rematch')}
              </Button>
              <Button tone="plain" onClick={() => onLineUp([])} className="!px-2">
                {t('New ducks')}
              </Button>
            </div>
          )}
        </Result>
      )}
    </GameBox>
  )
}

interface Hud {
  count: number // 3, 2, 1, then 0 once running
  ranks: string // rank of each duck, comma separated
  line: number // index of the newest call, -1 for none
  wild: boolean // final stretch
  slow: boolean
  won: boolean
  out: string // ducks knocked out so far, comma separated
  rare: '' | 'golden' | 'hole' // big banner while it is news
}

function Track({
  names,
  looks,
  sim,
  startAt,
  crowd,
  onDone,
}: {
  names: string[]
  looks: Look[]
  sim: RaceSim
  startAt: number
  crowd: string[]
  onDone: () => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const ground = useRef<HTMLDivElement>(null)
  const world = useRef<HTMLDivElement>(null)
  const ducks = useRef<(HTMLDivElement | null)[]>([])
  const dots = useRef<(HTMLSpanElement | null)[]>([])
  const [hud, setHud] = useState<Hud>({ count: 3, ranks: '', line: -1, wild: false, slow: false, won: false, out: '', rare: '' })
  const n = names.length
  const lane = n <= 4 ? 84 : n <= 7 ? 74 : 64

  // Positions go straight to the DOM every frame; React only re-renders when the
  // words or ranks change, which keeps a 12-duck race smooth on phones.
  useLayoutEffect(() => {
    const clock = slowMo(sim)
    const wonAt = sim.times[sim.order[0]]
    const duckW = lane * 0.88
    let unit = 8
    let raf = 0
    let shown = ''
    let ranksAt = -1
    let ranks = names.map((_, i) => i).join()

    const measure = () => {
      unit = root.current!.clientWidth / VIEW
      root.current!.style.setProperty('--u', `${unit}px`)
    }

    const paint = () => {
      const real = (Date.now() - startAt) / 1000
      const t = Math.min(sim.duration, Math.max(0, clock.at(real)))
      const xs = names.map((_, i) => positionAt(sim, i, t))
      const isOut = (i: number) => sim.out[i] <= t
      const lead = Math.max(...xs.map((x, i) => (isOut(i) ? 0 : x)))
      const cam = Math.min(TRACK + 11 - VIEW, Math.max(-PAD + 0.5, lead - VIEW * 0.7))
      ground.current!.style.transform = world.current!.style.transform = `translate3d(${-(cam + PAD) * unit}px,0,0)`

      xs.forEach((x, i) => {
        const el = ducks.current[i]
        if (!el) return
        // the beak, not the tail, is what crosses the line
        el.style.transform = `translate3d(${(x + PAD) * unit - duckW * 0.95}px,0,0)`
        dots.current[i]!.style.left = `${Math.min(100, x)}%`
        const ev = sim.events.find((e) => e.duck === i && t >= e.start && t < e.end)
        const key = ev ? `${ev.kind}${ev.start}` : t <= 0 ? 'wait' : isOut(i) ? 'out' : sim.times[i] <= t ? 'done' : real >= clock.total ? 'late' : 'run'
        if (el.dataset.key === key) return
        el.dataset.key = key
        const act = ev && ACT[ev.kind]
        el.querySelector('.race-prop-a')!.textContent = key === 'out' ? 'RIP' : (act?.a ?? '')
        el.querySelector('.race-prop-b')!.textContent = act?.b ?? ''
        if (ev) {
          el.style.setProperty('--d', `${ev.end - ev.start}s`)
          el.style.setProperty('--ago', `${ev.start - t}s`) // joins mid-event in the right place
          el.dataset.ev = ev.kind
        } else delete el.dataset.ev
        el.toggleAttribute('data-out', key === 'out')
        el.toggleAttribute('data-gold', sim.events.some((e) => e.duck === i && e.kind === 'golden' && t >= e.start))
        el.dataset.mood = act?.mood ?? (key === 'done' ? 'happy' : '')
        el.dataset.legs = act?.legs ?? (key === 'run' ? 'run' : key === 'done' ? 'cheer' : 'stop')
      })

      if (t - ranksAt > 0.3 || t < ranksAt || t >= wonAt) {
        ranksAt = t
        // ducks that have finished keep the place they finished in
        const place = names.map((_, i) => i).sort((a, b) => Math.min(sim.times[a], 1e6) - Math.min(sim.times[b], 1e6))
        const now = names.map((_, i) => i).sort((a, b) => {
          const fa = sim.times[a] <= t
          const fb = sim.times[b] <= t
          return fa && fb ? place.indexOf(a) - place.indexOf(b) : fa ? -1 : fb ? 1 : Number(isOut(a)) - Number(isOut(b)) || xs[b] - xs[a] || a - b
        })
        ranks = names.map((_, i) => now.indexOf(i)).join()
      }
      let line = -1
      while (line + 1 < sim.calls.length && sim.calls[line + 1].at <= t) line++
      const next: Hud = {
        count: real >= 0 ? 0 : Math.min(3, Math.ceil(-real)),
        ranks,
        line,
        wild: lead > 76,
        slow: clock.tight && real >= clock.from && real < clock.until,
        won: t >= wonAt,
        out: names.map((_, i) => i).filter(isOut).join(),
        rare: (sim.events.find((e) => EVENTS[e.kind].luck === 'rare' && t >= e.start && t < e.start + 1.9)?.kind ?? '') as Hud['rare'],
      }
      const id = JSON.stringify(next)
      if (id !== shown) {
        shown = id
        setHud(next)
      }
      return real < clock.total
    }

    const loop = () => {
      if (paint()) raf = requestAnimationFrame(loop)
      else onDone()
    }
    measure()
    loop()
    const ro = new ResizeObserver(() => {
      measure()
      paint()
    })
    ro.observe(root.current!)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [sim, startAt])

  const ranks = hud.ranks.split(',').map(Number)
  const out = hud.out ? hud.out.split(',').map(Number) : []
  const call = sim.calls[hud.line]
  const winner = sim.order[0]
  const say = hud.won
    ? { key: 'won', duck: winner, text: t('wins!') }
    : hud.slow
      ? { key: 'slow', duck: -1, text: t('Photo finish!') }
      : call
        ? { key: String(hud.line), duck: call.duck, text: tMaybe(call.text) }
        : { key: 'go', duck: -1, text: hud.count ? t('On your marks…') : t('And they’re off!') }

  return (
    <div>
      {/* whole track at a glance */}
      <div className="relative mx-3 mb-3 h-6" aria-hidden>
        <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-inset ring-1 ring-line" />
        <span className="absolute -right-3 top-1/2 -translate-y-1/2 text-lg leading-none">🏁</span>
        {looks.map((look, i) => (
          <span
            key={i}
            ref={(el) => (dots.current[i] = el)}
            className={`${out.includes(i) ? 'opacity-30' : ''} absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-night`}
            style={{ background: look.body, zIndex: n - ranks[i] || 0 }}
          />
        ))}
      </div>

      <div ref={root} className="race relative overflow-hidden rounded-2xl border-[6px] border-[color:var(--walnut)]" style={{ ['--lane' as string]: `${lane}px` }}>
        <div className="race-sky">
          <div className="race-crowd" data-wild={hud.wild || undefined} aria-hidden>
            {crowd.slice(0, 9).map((e, i) => (
              <span key={i}>{e}</span>
            ))}
          </div>
        </div>
        <div className="relative">
          {names.map((_, i) => (
            <div key={i} className="race-lane" />
          ))}
          <div ref={ground} className="race-world">
            <div className="race-ticks" />
            <div className="race-start" style={{ left: `calc(var(--u) * ${PAD})` }} />
            {[25, 50, 75].map((d) => (
              <span key={d} className="font-display absolute -top-9 rounded-md bg-night px-2 text-base text-white" style={{ left: `calc(var(--u) * ${d + PAD})` }}>
                {d === 50 ? t('Halfway') : `${d}%`}
              </span>
            ))}
            <div className="race-line" style={{ left: `calc(var(--u) * ${TRACK + PAD})` }} />
          </div>
          {/* names stay put, so they can be read while everything else moves */}
          {names.map((name, i) => (
            <span
              key={i}
              className="absolute left-1.5 flex max-w-[55%] items-center gap-1.5 rounded-full bg-night py-px pl-1 pr-2.5 text-sm font-bold text-white"
              style={{ top: lane * i + 5 }}
            >
              <span
                className={`min-w-[2.1rem] rounded-full px-1 text-center text-xs font-extrabold ${out.includes(i) ? 'bg-beet text-white' : ranks[i] === 0 && !hud.count ? 'bg-corn text-night' : 'bg-white text-night'}`}
              >
                {out.includes(i) ? t('OUT') : hud.count ? i + 1 : ordinal(ranks[i] || 0)}
              </span>
              <span className={`truncate ${out.includes(i) ? 'line-through' : ''}`}>{name}</span>
            </span>
          ))}
          <div ref={world} className="race-world">
            {looks.map((look, i) => (
              <div key={i} ref={(el) => (ducks.current[i] = el)} className="race-duck" style={{ top: lane * i + lane * 0.1 }}>
                <span className="race-prop race-prop-b" />
                <div className="race-fx">
                  <Duck look={look} />
                </div>
                <span className="race-prop race-prop-a" />
                <div className="race-goose" data-legs="fast">
                  <Duck look={GOOSE} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <AnimatePresence>
          {hud.rare && (
            <motion.p
              key={hud.rare}
              initial={{ scale: 2.4, rotate: -14, opacity: 0 }}
              animate={{ scale: 1, rotate: -5, opacity: 1 }}
              exit={{ scale: 0.7, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 17 }}
              className={`font-display pointer-events-none absolute left-1/2 top-2 z-20 -ml-[8.5rem] w-[17rem] rounded-xl border-4 border-white py-1.5 text-center text-3xl ${
                hud.rare === 'golden' ? 'bg-corn text-night' : 'bg-beet text-white'
              }`}
            >
              {hud.rare === 'golden' ? t('Golden Duck!') : t('Knocked out!')}
            </motion.p>
          )}
          {hud.count > 0 && (
            <motion.div key="count" exit={{ opacity: 0 }} className="absolute inset-0 z-20 grid place-items-center bg-black/35">
              <motion.span
                key={hud.count}
                initial={{ scale: 2, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="font-display grid h-28 w-28 place-items-center rounded-full bg-corn text-7xl text-night"
              >
                {hud.count}
              </motion.span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* commentary */}
      <div className="mt-3 grid min-h-[3.6rem] place-items-center rounded-2xl bg-night px-4 py-2 text-center text-lg font-bold leading-snug text-white" aria-live="polite">
        <motion.p key={say.key} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
          {say.duck >= 0 && <span className="text-corn">{names[say.duck]} </span>}
          {say.text}
        </motion.p>
      </div>
    </div>
  )
}

function Result({ names, looks, sim, children }: { names: string[]; looks: Look[]; sim: RaceSim; children: React.ReactNode }) {
  const [first, second] = sim.order
  const golden = sim.events.some((e) => e.duck === first && e.kind === 'golden')
  const gap = (i: number) => sim.times[i] - sim.times[first]
  // the winner's story: the last mishap it came back from
  const oops = sim.events.filter((e) => e.duck === first && EVENTS[e.kind].luck === 'bad').at(-1)
  return (
    <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mt-5">
      <div className="flex items-center gap-4 rounded-2xl bg-corn p-4 text-[#2a1b00]">
        <div data-legs="cheer" data-mood="happy" data-gold={golden || undefined} className="w-28 shrink-0 pt-4">
          <Duck look={looks[first]} crown />
        </div>
        <div className="min-w-0">
          <p className="font-display text-2xl leading-tight [overflow-wrap:anywhere] sm:text-3xl">{t('{name} wins!', { name: names[first] })}</p>
          <p className="mt-1 font-semibold">
            {Number.isFinite(gap(second)) ? t('Beat {name} by {s} seconds.', { name: names[second], s: gap(second).toFixed(2) }) : t('Nobody else even finished.')}
            {golden ? ` ${t('Pure gold.')}` : oops && ` ${t('Even though it {what}.', { what: t(PAST[oops.kind]!) })}`}
          </p>
        </div>
      </div>
      <ol className="mt-2 space-y-2">
        {sim.order.slice(1).map((d, i) => (
          <li key={d} className="tray flex items-center gap-3 px-3 py-1.5">
            <span className="w-7 text-center text-xl font-extrabold">{['🥈', '🥉'][i] ?? i + 2}</span>
            <Duck look={looks[d]} className="w-11 shrink-0" />
            <span className="min-w-0 truncate font-bold">{names[d]}</span>
            <span className="ml-auto shrink-0 tabular-nums text-soft">{Number.isFinite(gap(d)) ? t('+{s} s', { s: gap(d).toFixed(2) }) : sim.out[d] < Infinity ? t('Fell in a hole') : t('Still out there')}</span>
          </li>
        ))}
      </ol>
      {children}
    </motion.div>
  )
}

const PAST: Partial<Record<EventKind, Key>> = {
  trip: 'tripped over its own feet',
  shot: 'got shot down',
  offtrack: 'ran off the track',
  butterfly: 'chased a butterfly',
  bread: 'stopped for bread',
  selfie: 'stopped for a selfie',
  nap: 'took a nap',
  wrongway: 'ran the wrong way',
  police: 'got a speeding ticket',
}
