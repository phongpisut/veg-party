import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Burst, Button, EMOJIS, GameBox } from './ui'
import { Bar, FullPage, type Notice } from './FullPage'
import { t } from '../i18n'
import { MAX_AWARDS, MAX_PEOPLE, PRESETS, winnersOf, type Award, type AwardShow, type Nominee } from '../awards'
import type { Me, User } from '../types'

type Act = (act: string, data?: Record<string, unknown>) => void

const REVEAL_MS = 3000 // drumroll before the curtain opens

/** Icon, name and hint of an award, in the reader's language. */
function awardText(a: Award): { icon: string; name: string; hint: string } {
  const preset = PRESETS.find((p) => p.id === a.id)
  if (preset) return { icon: preset.icon, name: t(preset.name), hint: t(preset.hint) }
  // the host's own award: a leading emoji becomes its icon
  const [, icon, rest] = /^(\p{Extended_Pictographic}[\p{Emoji_Modifier}\u200d\ufe0f\p{Extended_Pictographic}]*)\s*(.*)$/u.exec(a.label) ?? []
  return { icon: icon ?? '🏅', name: rest || a.label, hint: '' }
}

/** Everyone in the room who should vote, and whether they all have. */
export function turnout(show: AwardShow, users: Map<string, User>) {
  const voters = new Set([...users.keys(), ...Object.keys(show.ballots)])
  const voted = Object.keys(show.ballots).length
  return { voted, total: voters.size, all: voted > 0 && voted === voters.size }
}

export function awardsNotice(show: AwardShow | null, me: Me, users: Map<string, User>, onOpen: () => void): Notice | null {
  if (!show || !me.name || Date.now() - show.lastTs > 60 * 60 * 1000) return null
  const base = { icon: '🏆', onOpen, label: t('Open the awards') }
  if (show.phase === 'stage') return { ...base, id: `${show.showId}:stage`, text: t('The ceremony has started!') }
  if (show.phase === 'done') return null
  if (show.hostId === me.id && turnout(show, users).all) return { ...base, id: `${show.showId}:ready`, text: t('Everyone has voted! Time for the ceremony.') }
  if (!show.ballots[me.id]) return { ...base, id: `${show.showId}:vote`, text: t('{name} opened the Party Awards!', { name: show.hostName }), label: t('Vote now') }
  return null
}

/** The box on the main page that leads to the full-screen show. */
export function AwardsCard({ show, me, onOpen }: { show: AwardShow | null; me: Me; onOpen: () => void }) {
  const status = show && { voting: t('Voting is open'), stage: t('On stage now'), done: t('Winners are in') }[show.phase]
  const label = !show
    ? t('Create the awards')
    : show.phase === 'stage'
      ? t('Watch the ceremony')
      : show.phase === 'done'
        ? t('See the winners')
        : show.ballots[me.id]
          ? t('Open the awards')
          : t('Vote now')
  return (
    <GameBox lid="gold" icon="🏆" title={t('Party Awards')} status={status && <span className="chip">{status}</span>}>
      <p>
        {show
          ? t('Hosted by {name}. {people} people, {awards} awards.', { name: show.hostName, people: show.people.length, awards: show.awards.length })
          : t('Vote for your friends in silly categories, then hand out the trophies one by one on the big stage.')}
      </p>
      <Button onClick={onOpen} disabled={!me.name} className="mt-4 max-sm:w-full">
        {label}
      </Button>
    </GameBox>
  )
}

/** Full screen. Stays mounted while closed, so half-done picks survive a trip back to the games. */
export default function AwardsPage({
  open,
  show,
  me,
  users,
  onAct,
  onClose,
}: {
  open: boolean
  show: AwardShow | null
  me: Me
  users: Map<string, User>
  onAct: Act
  onClose: () => void
}) {
  const [again, setAgain] = useState(false) // setting up the next show after one has finished
  const setup = !show || (again && show.phase === 'done')
  const stage = !!show && show.phase === 'stage'
  useEffect(() => setAgain(false), [show?.showId])

  function create(people: Nominee[], awards: Award[], hideVoters: boolean) {
    onAct('create', { showId: `${me.id.slice(0, 8)}-${Date.now()}`, hostName: me.name, people, awards, hideVoters })
  }

  return (
    <FullPage open={open} title={t('Party Awards')} tone={stage ? 'page-plum' : ''} scrollKey={`${setup}${show?.phase}${show?.step}`} onClose={onClose}>
        {setup ? (
          <Setup users={users} onCreate={create} onCancel={show ? () => setAgain(false) : undefined} />
        ) : show.phase === 'voting' ? (
          <Ballot key={show.showId} show={show} me={me} users={users} onAct={onAct} />
        ) : stage ? (
          <Stage key={show.step} show={show} isHost={show.hostId === me.id} onNext={() => onAct('next', { step: show.step })} />
        ) : (
          <Summary show={show} open={open} isHost={show.hostId === me.id} onAgain={() => setAgain(true)} onAct={onAct} />
        )}
    </FullPage>
  )
}

// ---------------------------------------------------------------- setting up

function Setup({ users, onCreate, onCancel }: { users: Map<string, User>; onCreate: (p: Nominee[], a: Award[], hideVoters: boolean) => void; onCancel?: () => void }) {
  const [out, setOut] = useState<string[]>([]) // people in the room the host left out; newcomers are in by default
  const [guests, setGuests] = useState<Nominee[]>([])
  const [name, setName] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [own, setOwn] = useState<string[]>([])
  const [label, setLabel] = useState('')
  const [hideVoters, setHideVoters] = useState(false)

  const people: Nominee[] = [...[...users.values()].filter((u) => !out.includes(u.id)), ...guests].slice(0, MAX_PEOPLE)
  const awards: Award[] = [
    ...PRESETS.filter((p) => picked.includes(p.id)).map((p) => ({ id: p.id, label: '' })),
    ...own.map((o) => ({ id: '', label: o })),
  ].slice(0, MAX_AWARDS)
  const ready = people.length >= 2 && awards.length >= 1
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

  function addGuests(e: FormEvent) {
    e.preventDefault()
    const names = name.split(',').map((n) => n.trim().slice(0, 24)).filter((n) => n && !guests.some((g) => g.name === n))
    // give each a face the room isn't using yet
    const taken = [...users.values(), ...guests].map((p) => p.emoji)
    const free = EMOJIS.filter((em) => !taken.includes(em))
    setGuests([...guests, ...names.map((n, i) => ({ name: n, emoji: free[i] ?? EMOJIS[(guests.length + i) % EMOJIS.length] }))])
    setName('')
  }
  function addOwn(e: FormEvent) {
    e.preventDefault()
    const text = label.trim()
    if (text && !own.includes(text)) setOwn([...own, text])
    setLabel('')
  }

  return (
    <>
      <div className="mx-auto w-full max-w-3xl flex-1 space-y-5 px-3 pb-6 pt-1 sm:px-5">
        <section className="box p-4 sm:p-6">
          <h2 className="text-2xl leading-tight">{t('Who can win?')}</h2>
          <p className="mt-1 text-soft">{t('Everyone in the room is in. Tap a name to leave them out.')}</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {[...users.values()].map((u) => {
              const on = !out.includes(u.id)
              return (
                <li key={u.id} className="max-w-full">
                  <button aria-pressed={on} onClick={() => setOut(toggle(out, u.id))} className="pick flex min-h-11 max-w-full items-center gap-2 rounded-full py-1 pl-1.5 pr-3.5">
                    <span className="token h-8 w-8 text-lg">{u.emoji}</span>
                    <span className="truncate font-bold">{u.name}</span>
                    <span aria-hidden className="w-4 text-center font-extrabold">{on ? '✓' : ''}</span>
                  </button>
                </li>
              )
            })}
            {guests.map((g) => (
              <li key={g.name} className="max-w-full">
                <button
                  aria-label={t('Remove {name}', { name: g.name })}
                  onClick={() => setGuests(guests.filter((x) => x !== g))}
                  className="pick flex min-h-11 max-w-full items-center gap-2 rounded-full py-1 pl-1.5 pr-3.5"
                  aria-pressed
                >
                  <span className="token h-8 w-8 text-lg">{g.emoji}</span>
                  <span className="truncate font-bold">{g.name}</span>
                  <span aria-hidden className="w-4 text-center text-xl font-extrabold leading-none">×</span>
                </button>
              </li>
            ))}
          </ul>
          <form onSubmit={addGuests} className="mt-4 flex gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-label={t('Add someone who isn’t here')}
              placeholder={t('Add someone who isn’t here')}
              className="field min-w-0 flex-1 px-4"
            />
            <Button tone="plain" disabled={!name.trim()}>
              {t('Add')}
            </Button>
          </form>
        </section>

        <section className="box p-4 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-2xl leading-tight">{t('Which awards this year?')}</h2>
            <button onClick={() => setPicked(picked.length ? [] : PRESETS.map((p) => p.id))} className="link shrink-0">
              {picked.length ? t('Clear') : t('Pick all')}
            </button>
          </div>
          <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {PRESETS.map((p) => (
              <li key={p.id}>
                <button aria-pressed={picked.includes(p.id)} onClick={() => setPicked(toggle(picked, p.id))} className="pick flex h-full w-full items-center gap-3 rounded-2xl p-3 text-left">
                  <span className="text-3xl leading-none">{p.icon}</span>
                  <span className="min-w-0">
                    <span className="block text-lg font-bold leading-tight">{t(p.name)}</span>
                    <span className="pick-hint mt-0.5 block text-sm">{t(p.hint)}</span>
                  </span>
                </button>
              </li>
            ))}
            {own.map((o) => {
              const a = awardText({ id: '', label: o })
              return (
                <li key={o}>
                  <button
                    aria-pressed
                    aria-label={t('Remove {name}', { name: a.name })}
                    onClick={() => setOwn(own.filter((x) => x !== o))}
                    className="pick flex h-full w-full items-center gap-3 rounded-2xl p-3 text-left"
                  >
                    <span className="text-3xl leading-none">{a.icon}</span>
                    <span className="min-w-0 text-lg font-bold leading-tight [overflow-wrap:anywhere]">{a.name}</span>
                    <span aria-hidden className="ml-auto text-2xl font-extrabold leading-none">×</span>
                  </button>
                </li>
              )
            })}
          </ul>
          <form onSubmit={addOwn} className="mt-4">
            <label className="font-bold">
              {t('Make your own award')}
              <span className="mt-1.5 flex gap-2">
                <input value={label} maxLength={48} onChange={(e) => setLabel(e.target.value)} placeholder={t('e.g. 🎤 Karaoke Monster')} className="field min-w-0 flex-1 px-4" />
                <Button tone="plain" disabled={!label.trim()}>
                  {t('Add')}
                </Button>
              </span>
            </label>
          </form>
        </section>

        <section className="box p-4 sm:p-6">
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input type="checkbox" checked={hideVoters} onChange={(e) => setHideVoters(e.target.checked)} className="h-6 w-6 shrink-0 accent-[color:var(--leaf)]" />
            <span>
              <span className="block text-lg font-bold leading-tight">{t('Hide who voted')}</span>
              <span className="mt-0.5 block text-soft">{t('The summary still counts the votes, without voters’ names and icons.')}</span>
            </span>
          </label>
        </section>
      </div>
      <Bar>
        <span className="mr-auto font-bold">
          {ready ? t('{people} people · {awards} awards', { people: people.length, awards: awards.length }) : t('Pick at least 2 people and 1 award')}
        </span>
        {onCancel && (
          <Button tone="plain" onClick={onCancel}>
            {t('Cancel')}
          </Button>
        )}
        <Button disabled={!ready} onClick={() => onCreate(people.map(({ id, name, emoji }) => ({ id, name, emoji })), awards, hideVoters)}>
          {t('Open the voting')}
        </Button>
      </Bar>
    </>
  )
}

// ---------------------------------------------------------------- voting

function Ballot({ show, me, users, onAct }: { show: AwardShow; me: Me; users: Map<string, User>; onAct: Act }) {
  const total = show.awards.length
  const mine = show.ballots[me.id]
  const [picks, setPicks] = useState<number[]>(() => mine ?? show.awards.map(() => -1))
  const [at, setAt] = useState(0) // === total means the review list
  const [editing, setEditing] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  useEffect(() => () => clearTimeout(timer.current), [])

  const isHost = show.hostId === me.id
  const { voted, total: voters, all } = turnout(show, users)
  const complete = picks.every((p) => p >= 0)

  function pick(person: number) {
    const next = picks.map((p, i) => (i === at ? person : p))
    setPicks(next)
    // a beat to see the choice land, then on to the next one (or the review, once all are filled)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setAt(next.every((p) => p >= 0) ? total : Math.min(at + 1, total)), 280)
  }
  function go(to: number) {
    clearTimeout(timer.current)
    setAt(to)
  }

  const waiting = mine && !editing
  const award = at < total ? awardText(show.awards[at]) : null

  return (
    <>
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-3 pb-6 pt-1 sm:px-5">
        {waiting ? (
          <section className="box m-auto w-full max-w-lg p-5 text-center sm:p-8">
            <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 240, damping: 13 }} className="text-6xl leading-tight">
              🗳️
            </motion.div>
            <h2 className="mt-2 text-3xl leading-tight">{all ? t('Everyone has voted!') : t('Your votes are in!')}</h2>
            <p className="mt-2 text-soft">
              {isHost ? t('The winners stay secret until the ceremony.') : t('{name} will start the ceremony once everyone has voted.', { name: show.hostName })}
            </p>
            <ul className="mt-5 flex flex-wrap justify-center gap-3">
              {[...users.values()].map((u) => (
                <li key={u.id} className={`relative ${show.ballots[u.id] ? '' : 'opacity-50'}`} title={u.name}>
                  <span className="token h-12 w-12 text-2xl">{u.emoji}</span>
                  {show.ballots[u.id] && <span className="absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full bg-leaf text-sm font-extrabold text-white">✓</span>}
                </li>
              ))}
            </ul>
            <button onClick={() => { setEditing(true); setAt(total) }} className="link mt-4">
              {t('Change my votes')}
            </button>
          </section>
        ) : (
          <>
            <div className="mb-3 flex gap-1" aria-hidden>
              {show.awards.map((_, i) => (
                <span key={i} className={`h-2.5 flex-1 rounded-full ${i === at ? 'bg-white' : picks[i] >= 0 ? 'bg-corn' : 'bg-black/35'}`} />
              ))}
            </div>
            <AnimatePresence mode="wait" initial={false}>
              <motion.section key={at} initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -40, opacity: 0 }} transition={{ duration: 0.16 }} className="box p-4 sm:p-6">
                {award ? (
                  <>
                    <div className="text-center">
                      <p className="font-bold text-soft">{t('Award {n} of {total}', { n: at + 1, total })}</p>
                      <div className="mt-1 text-6xl leading-tight">{award.icon}</div>
                      <h2 className="mt-1 text-3xl leading-tight [overflow-wrap:anywhere] sm:text-4xl">{award.name}</h2>
                      {award.hint && <p className="mt-1.5 text-soft">{award.hint}</p>}
                    </div>
                    <ul className="mt-5 grid grid-cols-2 gap-2.5 min-[430px]:grid-cols-3 sm:grid-cols-4">
                      {show.people.map((p, i) => (
                        <li key={i} className="min-w-0">
                          <button aria-pressed={picks[at] === i} onClick={() => pick(i)} className="pick flex w-full flex-col items-center gap-1.5 rounded-2xl px-2 pb-2 pt-3">
                            <span className="token h-14 w-14 text-3xl">{p.emoji}</span>
                            <span className="max-w-full truncate font-bold">{p.name}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <>
                    <h2 className="text-3xl leading-tight">{t('Check your votes')}</h2>
                    <p className="mt-1 text-soft">{t('Tap one to change it.')}</p>
                    <p className="mt-1 font-bold">{show.hideVoters ? `🙈 ${t('Your name stays hidden in the summary.')}` : `👀 ${t('The summary will show who you voted for.')}`}</p>
                    <ul className="mt-4 space-y-2">
                      {show.awards.map((a, i) => {
                        const { icon, name } = awardText(a)
                        const p = show.people[picks[i]]
                        return (
                          <li key={i}>
                            <button onClick={() => go(i)} className="tray flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-line">
                              <span className="text-2xl leading-none">{icon}</span>
                              <span className="min-w-0 flex-1">
                                <span className="block leading-snug text-soft">{name}</span>
                                <span className="block truncate text-lg font-bold">{p ? p.name : t('Not picked yet')}</span>
                              </span>
                              {p && <span className="token h-10 w-10 text-2xl">{p.emoji}</span>}
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </>
                )}
              </motion.section>
            </AnimatePresence>
          </>
        )}
      </div>

      <Bar>
        {!waiting &&
          (award ? (
            <div className="flex w-full justify-between gap-3">
              <Button tone="plain" disabled={at === 0} onClick={() => go(at - 1)}>
                {t('Back')}
              </Button>
              <Button tone="plain" onClick={() => go(complete ? total : at + 1)}>
                {t('Next')}
              </Button>
            </div>
          ) : (
            <Button
              tone="leaf"
              disabled={!complete}
              onClick={() => {
                onAct('ballot', { picks, name: me.name, emoji: me.emoji })
                setEditing(false)
              }}
              className="w-full !min-h-[3.4rem] text-xl sm:w-auto sm:!px-10"
            >
              {t('Send my votes')}
            </Button>
          ))}
        {waiting && (
          <span className="font-bold" role="status">
            {t('{n} of {total} people have voted', { n: voted, total: voters })}
          </span>
        )}
        {isHost && waiting && (
          <Button tone={all ? 'leaf' : 'plain'} onClick={() => onAct('start')} className={`max-sm:w-full ${all ? '!min-h-[3.4rem] text-xl sm:!px-10' : ''}`}>
            {all ? t('Start the ceremony') : t('Start without the rest')}
          </Button>
        )}
        {isHost && (waiting || !!award) && (
          <button onClick={() => onAct('close')} className="link">
            {t('Cancel the awards')}
          </button>
        )}
      </Bar>
    </>
  )
}

// ---------------------------------------------------------------- the ceremony

function Stage({ show, isHost, onNext }: { show: AwardShow; isHost: boolean; onNext: () => void }) {
  // someone who arrives late sees the winner straight away instead of a second drumroll
  const [open, setOpen] = useState(!show.live)
  useEffect(() => {
    if (open) return
    const timer = setTimeout(() => setOpen(true), REVEAL_MS)
    return () => clearTimeout(timer)
  }, [])

  const { icon, name, hint } = awardText(show.awards[show.step])
  const { winners, votes, total } = winnersOf(show, show.step)
  const last = show.step === show.awards.length - 1
  const many = winners.length > 2

  return (
    <>
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-3 pb-5 text-center text-white">
        <p className="chip">{t('Award {n} of {total}', { n: show.step + 1, total: show.awards.length })}</p>
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 16 }}>
          <div className="stage-icon mt-2 leading-tight">{icon}</div>
          <h2 className="text-[2rem] leading-tight text-corn [overflow-wrap:anywhere] sm:text-5xl">{name}</h2>
          {hint && <p className="mt-1 text-lg text-[#ecd9e8]">{hint}</p>}
        </motion.div>

        <div className="stage mt-4 w-full max-w-xl" data-open={open || undefined}>
          <div className="stage-light" />
          {/* laid out from the start, so the stage is already tall enough for a big tie */}
          <div className={`relative flex min-h-[inherit] flex-col items-center justify-end px-3 pt-16 ${open ? '' : 'invisible'}`}>
              <motion.div
                key={String(open)}
                role="status"
                initial={show.live ? { y: 60, scale: 0.5, opacity: 0 } : false}
                animate={{ y: 0, scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 200, damping: 13, delay: 0.25 }}
                className="w-full"
              >
                {winners.length > 1 && <p className="mb-1 text-lg font-bold text-corn">{t('It’s a tie!')}</p>}
                <ul className="flex flex-wrap items-end justify-center gap-x-4 gap-y-1">
                  {winners.map((w) => (
                    <li key={w} className="min-w-0 max-w-full">
                      <span className="relative mx-auto block w-max">
                        <span className={`token ${many ? 'h-14 w-14 text-3xl' : 'h-24 w-24 text-6xl'}`}>{show.people[w].emoji}</span>
                        <span className={`absolute left-1/2 -translate-x-1/2 ${many ? '-top-4 text-xl' : '-top-7 text-4xl'}`}>👑</span>
                      </span>
                      <span className={`font-display mt-1 block leading-tight [overflow-wrap:anywhere] ${many ? 'max-w-[8rem] text-lg' : winners.length > 1 ? 'max-w-[11rem] text-2xl' : 'text-4xl'}`}>
                        {show.people[w].name}
                      </span>
                    </li>
                  ))}
                </ul>
              </motion.div>
            <div className="stage-podium mt-2 font-bold">{t('{n} of {total} votes', { n: votes, total })}</div>
          </div>
          <div className="stage-curtain stage-left" />
          <div className="stage-curtain stage-right" />
          <div className="stage-valance" />
          {!open && (
            <motion.p
              className="font-display absolute inset-x-4 top-[42%] mx-auto w-max max-w-[92%] rounded-xl bg-corn px-4 py-2 text-xl text-night sm:text-2xl"
              animate={{ rotate: [-1.5, 1.5, -1.5] }}
              transition={{ repeat: Infinity, duration: 0.18 }}
            >
              🥁 {t('And the winner is…')}
            </motion.p>
          )}
          {open && show.live && <Burst />}
        </div>
      </div>
      <Bar>
        {isHost ? (
          <Button onClick={onNext} disabled={!open} className="w-full !min-h-[3.4rem] text-xl sm:w-auto sm:!px-12">
            {last ? t('Show the summary') : t('Next award')} ›
          </Button>
        ) : (
          <p className="py-2 text-center">{t('Waiting for {name} to open the next one…', { name: show.hostName })}</p>
        )}
      </Bar>
    </>
  )
}

// ---------------------------------------------------------------- the summary

const voteCount = (n: number) => (n === 1 ? t('1 vote') : t('{n} votes', { n }))

type Result = Nominee & { total: number; won: number; rows: { icon: string; name: string; votes: number; won: boolean; voters: Nominee[] }[] }

/** One person's evening: every category they got votes in, the ones they won first. */
function ResultCard({ p, top }: { p: Result; top?: boolean }) {
  return (
    <>
      <div className={`flex items-center gap-3 p-3.5 ${top ? 'bg-corn text-[#2a1b00]' : 'border-b-2 border-line'}`}>
        <span className="relative">
          <span className="token h-14 w-14 text-3xl">{p.emoji}</span>
          {top && <span className="absolute -left-2 -top-3 -rotate-[24deg] text-2xl">👑</span>}
        </span>
        <span className="min-w-0">
          <span className="font-display block truncate text-2xl leading-normal">{p.name}</span>
          <span className="block font-bold">
            {p.won > 0 && `${p.won === 1 ? t('1 award') : t('{n} awards', { n: p.won })} · `}
            {voteCount(p.total)}
          </span>
        </span>
      </div>
      <ul className="space-y-1 p-3.5">
        {p.rows.map((a, k) => (
          <li key={k} className="py-1">
            <div className="flex items-center gap-3">
              <span className="text-2xl leading-none">{a.icon}</span>
              <span className={`min-w-0 flex-1 leading-snug [overflow-wrap:anywhere] ${a.won ? 'font-bold' : 'text-soft'}`}>{a.name}</span>
              <span className={`shrink-0 ${a.won ? 'font-bold' : 'text-soft'}`}>
                {a.won && '🏆 '}
                {voteCount(a.votes)}
              </span>
            </div>
            {a.voters.length > 0 && (
              <ul aria-label={t('Voted by')} className="mt-1.5 flex flex-wrap gap-1.5 pl-9">
                {a.voters.map((v) => (
                  <li key={v.id} className="flex max-w-full items-center gap-1.5 rounded-full bg-inset py-0.5 pl-0.5 pr-2.5 text-sm">
                    <span className="token h-7 w-7 text-base">{v.emoji}</span>
                    <span className="truncate">{v.name}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}

function Summary({ show, open, isHost, onAgain, onAct }: { show: AwardShow; open: boolean; isHost: boolean; onAgain: () => void; onAct: Act }) {
  const results = show.awards.map((a, i) => ({ ...awardText(a), ...winnersOf(show, i) }))
  const votersOf = (award: number, person: number) =>
    show.hideVoters ? [] : Object.entries(show.ballots).flatMap(([id, picks]) => (picks[award] === person ? [show.voters[id]] : []))
  const everyone: Result[] = show.people
    .map((p, i) => {
      const rows = results
        .map((r, a) => ({ icon: r.icon, name: r.name, votes: r.tally[i], won: r.winners.includes(i), voters: votersOf(a, i) }))
        .filter((r) => r.votes)
        .sort((a, b) => Number(b.won) - Number(a.won) || b.votes - a.votes)
      return { ...p, rows, won: rows.filter((r) => r.won).length, total: rows.reduce((n, r) => n + r.votes, 0) }
    })
    .sort((a, b) => b.won - a.won || b.total - a.total)
  const winners = everyone.filter((p) => p.won)
  const close = everyone.filter((p) => !p.won && p.total) // got votes, but never the most
  const others = everyone.filter((p) => !p.total)
  const most = winners[0]?.won

  return (
    <>
      <div className="relative mx-auto w-full max-w-4xl flex-1 px-3 pb-6 pt-1 sm:px-5">
        {open && show.live && (
          <div className="absolute inset-x-0 top-40">
            <Burst />
          </div>
        )}
        <h2 className="mb-4 text-center text-4xl leading-tight text-[color:var(--on-table)] sm:text-5xl">{t('Tonight’s winners')}</h2>
        <ul className="grid items-start gap-4 sm:grid-cols-2">
          {winners.map((p, i) => (
            <motion.li key={i} initial={show.live ? { y: 40, opacity: 0 } : false} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 180, damping: 18, delay: i * 0.12 }} className="box overflow-hidden">
              <ResultCard p={p} top={p.won === most} />
            </motion.li>
          ))}
        </ul>
        {close.length + others.length > 0 && (
          <h3 className="mb-3 mt-7 text-center text-2xl leading-tight text-[color:var(--on-table)]">{t('No trophy, still loved')} 💛</h3>
        )}
        {close.length > 0 && (
          <ul className="grid items-start gap-4 sm:grid-cols-2">
            {close.map((p, i) => (
              <li key={i} className="box overflow-hidden">
                <ResultCard p={p} />
              </li>
            ))}
          </ul>
        )}
        {others.length > 0 && (
          <section className="box mt-4 p-4">
            <ul className="flex flex-wrap gap-2">
              {others.map((p, i) => (
                <li key={i} className="flex max-w-full items-center gap-2 rounded-full bg-inset py-1.5 pl-1.5 pr-3.5">
                  <span className="token h-8 w-8 text-lg">{p.emoji}</span>
                  <span className="truncate font-bold">{p.name}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <Bar>
        <Button onClick={onAgain}>{t('New awards')}</Button>
        {isHost && (
          <button onClick={() => onAct('close')} className="link">
            {t('Close the awards')}
          </button>
        )}
      </Bar>
    </>
  )
}
