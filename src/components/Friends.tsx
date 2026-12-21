import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Burst, Button, GameBox } from './ui'
import { Bar, FullPage, type Notice } from './FullPage'
import { t, tx } from '../i18n'
import {
  GUESS_SECONDS,
  MAX_ANSWER,
  MIN_PLAYERS,
  QUESTIONS,
  REVEAL_SECONDS,
  answerOn,
  dealQuestions,
  isRight,
  leaderboard,
  playerOf,
  type FriendGame,
  type Player,
} from '../friends'
import type { Me, User } from '../types'

type Act = (act: string, data?: Record<string, unknown>) => void

/** A question in the reader's language, with the two names filled in. */
function questionText(game: FriendGame, q: number): { icon: string; text: string } {
  const found = QUESTIONS.find((x) => x.id === game.questions[q])!
  return { icon: found.icon, text: t(found.text, { a: game.names[0] ?? '', b: game.names[1] ?? '' }) }
}

const everyoneIn = (game: FriendGame, users: Map<string, User>) =>
  game.players.length >= MIN_PLAYERS && [...users.keys()].every((id) => playerOf(game, id))

export function friendsNotice(game: FriendGame | null, me: Me, users: Map<string, User>, onOpen: () => void): Notice | null {
  if (!game || !me.name || game.phase === 'done' || Date.now() - game.lastTs > 60 * 60 * 1000) return null
  const base = { icon: '🧠', onOpen }
  if (game.phase === 'playing') return { ...base, id: `${game.gameId}:play`, text: t('Know Your Friend is on!'), label: playerOf(game, me.id) ? t('Play') : t('Watch') }
  if (game.hostId === me.id && everyoneIn(game, users)) return { ...base, id: `${game.gameId}:ready`, text: t('Everyone has answered! Time to play.'), label: t('Open') }
  if (!playerOf(game, me.id)) return { ...base, id: `${game.gameId}:join`, text: t('{name} started Know Your Friend!', { name: game.hostName }), label: t('Join') }
  return null
}

/** The box on the main page that leads to the full-screen game. */
export function FriendsCard({ game, me, onOpen }: { game: FriendGame | null; me: Me; onOpen: () => void }) {
  const status = game && { answering: t('Open to join'), playing: t('Guessing now'), done: t('Game over') }[game.phase]
  const label = !game ? t('Start a game') : game.phase === 'done' ? t('See the results') : playerOf(game, me.id) ? t('Open') : game.phase === 'playing' ? t('Watch') : t('Join')
  return (
    <GameBox lid="leaf" icon="🧠" title={t('Know Your Friend')} status={status && <span className="chip">{status}</span>}>
      <p>
        {game
          ? t('Hosted by {name}. {n} playing.', { name: game.hostName, n: game.players.length })
          : t('Everyone answers 5 questions about themselves. Then the answers come up without names, and you guess who wrote each one.')}
      </p>
      <Button onClick={onOpen} disabled={!me.name} className="mt-4 max-sm:w-full">
        {label}
      </Button>
    </GameBox>
  )
}

export default function FriendsPage({
  open,
  game,
  me,
  users,
  onAct,
  onClose,
}: {
  open: boolean
  game: FriendGame | null
  me: Me
  users: Map<string, User>
  onAct: Act
  onClose: () => void
}) {
  const [answers, setAnswers] = useState<string[]>([])
  const [form, setForm] = useState<'' | 'open' | 'watch'>('') // what this person chose, if anything
  useEffect(() => {
    setAnswers([])
    setForm('')
  }, [game?.gameId])

  const create = () => onAct('create', { gameId: `${me.id.slice(0, 8)}-${Date.now()}`, hostName: me.name, ...dealQuestions([...users.values()].map((u) => u.name)) })
  const joined = !!game && !!playerOf(game, me.id)
  // when the game starts under someone who is still typing, let them finish and join late
  const writing =
    !!game && game.phase !== 'done' && (form === 'open' || (!joined && form !== 'watch' && (game.phase === 'answering' || answers.some((a) => a?.trim()))))
  const isHost = game?.hostId === me.id

  return (
    <FullPage
      open={open}
      title={t('Know Your Friend')}
      tone={game?.phase === 'playing' && !writing ? 'page-pond' : ''}
      scrollKey={`${game?.gameId}${game?.phase}${game?.round}${writing}`}
      onClose={onClose}
    >
      {!game ? (
        <Intro onCreate={create} />
      ) : writing ? (
        <AnswerForm
          game={game}
          answers={answers}
          setAnswers={setAnswers}
          onSend={() => {
            onAct('join', { name: me.name, emoji: me.emoji, answers })
            setForm('')
          }}
          onWatch={() => setForm('watch')}
          watchLabel={joined ? t('Cancel') : t('Just watch')}
        />
      ) : game.phase === 'answering' ? (
        <WaitingRoom
          game={game}
          users={users}
          isHost={isHost}
          joined={joined}
          onEdit={() => {
            setAnswers(playerOf(game, me.id)?.answers ?? answers)
            setForm('open')
          }}
          onAct={onAct}
        />
      ) : game.phase === 'playing' ? (
        <Round key={game.round} game={game} me={me} isHost={isHost} joined={joined} onJoin={() => setForm('open')} onAct={onAct} />
      ) : (
        <Results game={game} open={open} isHost={isHost} onAgain={create} onAct={onAct} />
      )}
    </FullPage>
  )
}

// ---------------------------------------------------------------- before the game

function Intro({ onCreate }: { onCreate: () => void }) {
  return (
    <>
      <section className="box m-auto w-[calc(100%-1.5rem)] max-w-lg p-5 sm:p-8">
        <div className="text-center text-6xl leading-tight">🧠</div>
        <h2 className="mt-1 text-center text-3xl leading-tight">{t('How well do you know them?')}</h2>
        <ol className="mt-4 space-y-3">
          {[t('Everyone gets the same 5 random questions and answers for themselves.'), t('Answers come up one by one, without a name.'), t('You have 15 seconds to pick who wrote it. Most right answers wins.')].map((line, i) => (
            <li key={i} className="flex gap-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-leaf font-extrabold text-white">{i + 1}</span>
              <span className="pt-0.5">{line}</span>
            </li>
          ))}
        </ol>
      </section>
      <Bar>
        <Button onClick={onCreate} className="w-full !min-h-[3.4rem] text-xl sm:w-auto sm:!px-10">
          {t('Start a game')}
        </Button>
      </Bar>
    </>
  )
}

function AnswerForm({
  game,
  answers,
  setAnswers,
  onSend,
  onWatch,
  watchLabel,
}: {
  game: FriendGame
  answers: string[]
  setAnswers: (a: string[]) => void
  onSend: () => void
  onWatch: () => void
  watchLabel: string
}) {
  const done = game.questions.filter((_, i) => answers[i]?.trim()).length
  const ready = done === game.questions.length
  function submit(e: FormEvent) {
    e.preventDefault()
    if (ready) onSend()
  }
  return (
    <form onSubmit={submit} className="flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-2xl flex-1 px-3 pb-6 pt-1 text-[color:var(--on-table)] sm:px-5">
        <h2 className="text-3xl leading-tight">{t('Tell us about you')}</h2>
        <p className="mt-1 text-[color:var(--on-table-soft)]">{t('Your name stays hidden until the reveal. Honest answers are the funniest.')}</p>
        <div className="mt-4 space-y-3">
          {game.questions.map((_, i) => {
            const q = questionText(game, i)
            return (
              <label key={i} className="box block p-4">
                <span className="flex items-start gap-3">
                  <span className="text-3xl leading-none">{q.icon}</span>
                  <span className="min-w-0 pt-0.5 text-lg font-bold leading-snug [overflow-wrap:anywhere]">{q.text}</span>
                </span>
                <input
                  value={answers[i] ?? ''}
                  maxLength={MAX_ANSWER}
                  enterKeyHint={i < game.questions.length - 1 ? 'next' : 'send'}
                  onChange={(e) => setAnswers(game.questions.map((_, k) => (k === i ? e.target.value : answers[k] ?? '')))}
                  onKeyDown={(e) => {
                    // Enter walks down the list before it sends
                    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                    const next = [...e.currentTarget.form!.querySelectorAll('input')][i + 1]
                    if (next) {
                      e.preventDefault()
                      next.focus()
                    }
                  }}
                  placeholder={t('Your answer')}
                  className="field mt-3 w-full px-4"
                />
              </label>
            )
          })}
        </div>
      </div>
      <Bar>
        <span className="mr-auto font-bold tabular-nums">{t('{n} of {total}', { n: done, total: game.questions.length })}</span>
        <button type="button" onClick={onWatch} className="link">
          {watchLabel}
        </button>
        <Button tone="leaf" disabled={!ready}>
          {t('Send my answers')}
        </Button>
      </Bar>
    </form>
  )
}

function WaitingRoom({ game, users, isHost, joined, onEdit, onAct }: { game: FriendGame; users: Map<string, User>; isHost: boolean; joined: boolean; onEdit: () => void; onAct: Act }) {
  const others = [...users.values()].filter((u) => !playerOf(game, u.id))
  const all = everyoneIn(game, users)
  const enough = game.players.length >= MIN_PLAYERS
  return (
    <>
      <div className="flex flex-1 px-3 pb-6 pt-1">
        <section className="box m-auto w-full max-w-lg p-5 text-center sm:p-8">
          <h2 className="text-3xl leading-tight">{all ? t('Everyone is in!') : t('Who is playing?')}</h2>
          <p className="mt-1.5 text-soft">
            {!enough ? t('At least {n} people need to answer.', { n: MIN_PLAYERS }) : isHost ? t('Start whenever you like. Late friends can still join.') : t('Waiting for {name} to start…', { name: game.hostName })}
          </p>
          <ul className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-3">
            {[...game.players.map((p) => ({ ...p, in: true })), ...others.map((u) => ({ ...u, in: false }))].map((p) => (
              <motion.li key={p.id} layout className={`w-[4.75rem] ${p.in ? '' : 'opacity-75'}`}>
                <span className="relative mx-auto block w-max">
                  <span className="token h-14 w-14 text-3xl">{p.emoji}</span>
                  {p.in && <span className="absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full bg-leaf text-sm font-extrabold text-white">✓</span>}
                </span>
                <span className="mt-1.5 block truncate font-bold">{p.name}</span>
              </motion.li>
            ))}
          </ul>
          <button onClick={onEdit} className="link mt-4">
            {joined ? t('Change my answers') : t('I want to play too')}
          </button>
        </section>
      </div>
      <Bar>
        {isHost ? (
          <>
            <Button tone={all ? 'leaf' : 'corn'} disabled={!enough} onClick={() => onAct('start')} className="w-full !min-h-[3.4rem] text-xl sm:w-auto sm:!px-10">
              {t('Start guessing')}
            </Button>
            <button onClick={() => onAct('close')} className="link">
              {t('Cancel the game')}
            </button>
          </>
        ) : (
          <p className="py-2 font-bold">{t('{n} playing', { n: game.players.length })}</p>
        )}
      </Bar>
    </>
  )
}

// ---------------------------------------------------------------- one card

const Face = ({ p, className = 'h-8 w-8 text-lg' }: { p: Player; className?: string }) => <span className={`token ${className}`}>{p.emoji}</span>

function Round({ game, me, isHost, joined, onJoin, onAct }: { game: FriendGame; me: Me; isHost: boolean; joined: boolean; onJoin: () => void; onAct: Act }) {
  const secondsIn = () => Math.max(0, (Date.now() - game.roundAt) / 1000)
  const [now, setNow] = useState(secondsIn)
  const start = useRef(now).current
  useEffect(() => {
    const timer = setInterval(() => setNow(secondsIn()), 200)
    return () => clearInterval(timer)
  }, [])

  const left = Math.ceil(GUESS_SECONDS - now)
  const revealed = left <= 0
  const card = game.deck[game.round]
  const owner = playerOf(game, card.who)!
  const guesses = game.guesses[game.round] ?? {}
  const pick = guesses[me.id]
  const mine = card.who === me.id
  const last = game.round === game.deck.length - 1
  const { icon, text } = questionText(game, card.q)
  const answer = answerOn(game, card)

  // the host's page turns the cards; the others get a button if the host has vanished
  const next = () => onAct('next', { round: game.round })
  const due = now >= GUESS_SECONDS + REVEAL_SECONDS
  useEffect(() => {
    if (isHost && due) next()
  }, [isHost, due])
  const abandoned = joined && now > GUESS_SECONDS + REVEAL_SECONDS + 6

  return (
    <>
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-3 pb-5 sm:px-5">
        <div className="flex items-center gap-3">
          <span className="chip">{t('Card {n} of {total}', { n: game.round + 1, total: game.deck.length })}</span>
          <div className="h-3.5 flex-1 overflow-hidden rounded-full bg-black/40">
            <motion.div
              className={`h-full origin-left rounded-full ${left <= 5 ? 'bg-beet' : 'bg-corn'}`}
              initial={{ scaleX: Math.max(0, 1 - start / GUESS_SECONDS) }}
              animate={{ scaleX: 0 }}
              transition={{ duration: Math.max(0, GUESS_SECONDS - start), ease: 'linear' }}
            />
          </div>
          <span role="timer" aria-label={t('Seconds left')} className={`font-display grid h-12 w-12 shrink-0 place-items-center rounded-full text-2xl ${revealed ? 'bg-black/40 text-white' : left <= 5 ? 'bg-beet text-white' : 'bg-corn text-night'}`}>
            {Math.max(0, left)}
          </span>
        </div>

        <motion.section initial={{ rotateX: 80, y: 30, opacity: 0 }} animate={{ rotateX: 0, y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 170, damping: 17 }} className="box mt-3 p-5 text-center">
          <p className="text-lg font-bold leading-snug text-soft [overflow-wrap:anywhere]">
            {icon} {text}
          </p>
          <p className={`font-display mt-3 leading-tight [overflow-wrap:anywhere] ${answer.length > 40 ? 'text-2xl' : 'text-4xl sm:text-5xl'}`}>“{answer}”</p>
        </motion.section>

        {revealed ? (
          <Reveal game={game} owner={owner} me={me} />
        ) : mine ? (
          <div className="m-auto py-6 text-center text-white">
            <div className="text-6xl leading-tight">🤫</div>
            <h2 className="mt-1 text-3xl leading-tight">{t('This one is yours!')}</h2>
            <p className="mt-1 text-lg text-[#cfe3f1]">{t('Keep a straight face while they guess.')}</p>
          </div>
        ) : joined ? (
          <Picker people={game.players.filter((p) => p.id !== me.id)} pick={pick} onPick={(who) => onAct('guess', { round: game.round, who })} />
        ) : (
          <div className="m-auto py-6 text-center text-white">
            <div className="text-6xl leading-tight">🍿</div>
            <h2 className="mt-1 text-3xl leading-tight">{t('You are watching')}</h2>
            <Button onClick={onJoin} className="mt-4">
              {t('Answer 5 questions to join')}
            </Button>
          </div>
        )}
      </div>
      <Bar>
        {revealed && (isHost || abandoned) ? (
          <Button onClick={next} className="w-full !min-h-[3.4rem] text-xl sm:w-auto sm:!px-12">
            {last ? t('See the results') : t('Next card')} ›
          </Button>
        ) : (
          <p className="py-2 text-center font-bold" role="status">
            {revealed
              ? last
                ? t('Results coming up…')
                : t('Next card coming up…')
              : t('{n} of {total} have guessed', { n: Object.keys(guesses).length, total: game.players.length - 1 })}
          </p>
        )}
      </Bar>
    </>
  )
}

/** Pick a friend: tap a name, or type a few letters and press Enter. */
function Picker({ people, pick, onPick }: { people: Player[]; pick?: string; onPick: (id: string) => void }) {
  const [search, setSearch] = useState('')
  const found = people.filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()))
  return (
    <div className="mt-4">
      <h2 className="text-center text-2xl leading-tight text-white">{t('Who wrote this?')}</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (search.trim() && found.length) {
            onPick(found[0].id)
            setSearch('')
          }
        }}
        className="mt-2.5"
      >
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          // a phone keyboard would cover the names, so only computers start in the box
          autoFocus={matchMedia('(pointer: fine)').matches}
          aria-label={t('Type a name to search')}
          placeholder={t('Type a name to search')}
          enterKeyHint="done"
          autoComplete="off"
          className="field w-full px-4"
        />
      </form>
      <ul className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {found.map((p) => (
          <li key={p.id} className="min-w-0">
            <button aria-pressed={pick === p.id} onClick={() => onPick(p.id)} className="pick flex min-h-[3.4rem] w-full items-center gap-2.5 rounded-2xl px-2.5 py-1.5 text-left">
              <Face p={p} className="h-10 w-10 text-2xl" />
              <span className="truncate font-bold">{p.name}</span>
            </button>
          </li>
        ))}
      </ul>
      {!found.length && <p className="mt-3 text-center text-white">{t('Nobody by that name is playing.')}</p>}
    </div>
  )
}

function Reveal({ game, owner, me }: { game: FriendGame; owner: Player; me: Me }) {
  const card = game.deck[game.round]
  const guesses = game.guesses[game.round] ?? {}
  const mine = guesses[me.id]
  const right = mine && isRight(game, card, mine)
  return (
    <div className="relative mt-5 text-center text-white">
      <motion.div initial={{ scale: 0.3, rotate: -14, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 13 }}>
        <p className="text-lg font-bold text-[#cfe3f1]">{t('It was')}</p>
        <Face p={owner} className="mx-auto mt-1 h-24 w-24 text-6xl" />
        <h2 className="mt-2 text-4xl leading-tight text-corn [overflow-wrap:anywhere]">{owner.name}</h2>
      </motion.div>
      {mine && <p className={`mx-auto mt-2 w-max rounded-full px-4 py-1 text-lg font-extrabold ${right ? 'bg-leaf' : 'bg-beet'}`}>{right ? t('You got it! +1') : t('Not this time')}</p>}
      <GuessList game={game} round={game.round} className="mt-4 justify-center" />
      {right && <Burst />}
    </div>
  )
}

/** Everyone's pick for one card: guesser, arrow, who they picked. */
function GuessList({ game, round, className = '' }: { game: FriendGame; round: number; className?: string }) {
  const card = game.deck[round]
  const guesses = Object.entries(game.guesses[round] ?? {})
  if (!guesses.length) return <p className={`flex ${className}`}>{t('Nobody guessed.')}</p>
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`}>
      {guesses.map(([from, to]) => {
        const a = playerOf(game, from)
        const b = playerOf(game, to)
        if (!a || !b) return null
        const ok = isRight(game, card, to)
        return (
          <li key={from} className={`flex max-w-full items-center gap-1.5 rounded-full border-2 bg-card py-1 pl-1 pr-3 text-ink ${ok ? 'border-[#2fa561]' : 'border-transparent'}`}>
            <Face p={a} />
            <span className="truncate font-bold">{a.name}</span>
            <span aria-label={t('picked')} className="text-soft">→</span>
            <span className="truncate">{b.name}</span>
            <span className={`font-extrabold ${ok ? 'text-[#1c7a45] dark:text-[#6fdc9b]' : 'text-soft'}`}>{ok ? '✓' : '✗'}</span>
          </li>
        )
      })}
    </ul>
  )
}

// ---------------------------------------------------------------- the end

function Results({ game, open, isHost, onAgain, onAct }: { game: FriendGame; open: boolean; isHost: boolean; onAgain: () => void; onAct: Act }) {
  const rows = leaderboard(game)
  const cards = game.deck.length - 1 // nobody guesses their own
  return (
    <>
      <div className="relative mx-auto w-full max-w-2xl flex-1 px-3 pb-6 pt-1 sm:px-5">
        {open && game.live && (
          <div className="absolute inset-x-0 top-44">
            <Burst />
          </div>
        )}
        <h2 className="text-center text-4xl leading-tight text-[color:var(--on-table)]">{t('Who knows them best?')}</h2>
        <ol className="mt-4 space-y-2.5">
          {rows.map(({ player, right, place }, i) => (
            <motion.li
              key={player.id}
              initial={game.live ? { x: -40, opacity: 0 } : false}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: i * 0.1 }}
              className={`box flex items-center gap-3 px-3 py-2.5 ${place === 1 && right ? '!bg-corn text-[#2a1b00]' : ''}`}
            >
              <span className="w-8 shrink-0 text-center text-2xl font-extrabold">{(right > 0 && ['🥇', '🥈', '🥉'][place - 1]) || place}</span>
              <Face p={player} className="h-11 w-11 text-2xl" />
              <span className="min-w-0 truncate text-lg font-bold">{player.name}</span>
              <span className="ml-auto shrink-0 text-lg font-extrabold tabular-nums">{t('{n} of {total}', { n: right, total: cards })}</span>
            </motion.li>
          ))}
        </ol>

        <h2 className="mt-8 text-center text-3xl leading-tight text-[color:var(--on-table)]">{t('Who wrote what')}</h2>
        <ul className="mt-3 space-y-3">
          {game.deck.map((card, i) => {
            const owner = playerOf(game, card.who)!
            const { icon, text } = questionText(game, card.q)
            return (
              <li key={i} className="box p-4">
                <p className="font-bold leading-snug text-soft [overflow-wrap:anywhere]">
                  {icon} {text}
                </p>
                <p className="font-display mt-1.5 text-2xl leading-tight [overflow-wrap:anywhere]">“{answerOn(game, card)}”</p>
                <p className="mt-2 flex items-center gap-2">
                  <Face p={owner} />
                  <span className="min-w-0 truncate">{tx('by {name}', { name: <b>{owner.name}</b> })}</span>
                </p>
                <div className="tray mt-3 p-2.5">
                  <GuessList game={game} round={i} />
                </div>
              </li>
            )
          })}
        </ul>
      </div>
      <Bar>
        <Button onClick={onAgain}>{t('Play again')}</Button>
        {isHost && (
          <button onClick={() => onAct('close')} className="link">
            {t('Close the game')}
          </button>
        )}
      </Bar>
    </>
  )
}
