import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import JoinModal from './components/JoinModal'
import DuckRace from './components/DuckRace'
import WheelOfFortune from './components/WheelOfFortune'
import Calendar from './components/Calendar'
import Sheet from './components/Sheet'
import OnlineUsers from './components/OnlineUsers'
import Voting from './components/Voting'
import Toasts from './components/Toasts'
import ThemeToggle from './components/ThemeToggle'
import RoomCard from './components/RoomCard'
import GuessWho from './components/GuessWho'
import AwardsPage, { AwardsCard, awardsNotice } from './components/Awards'
import FriendsPage, { FriendsCard, friendsNotice } from './components/Friends'
import { Notices } from './components/FullPage'
import LangToggle from './components/LangToggle'
import ProfileForm from './components/ProfileForm'
import { Button } from './components/ui'
import * as nostr from './nostr'
import { foldVote, foldWheel } from './gameState'
import { COUNTDOWN_MS, MAX_DUCKS, RACE_VERSION } from './duckRace'
import { foldGuess } from './guessGame'
import { foldAwards } from './awards'
import { foldFriends } from './friends'
import { nameAwards, nameFriends, nameGuess, nameRace, nameVote, nameWheel, type People } from './people'
import { t, useLang } from './i18n'
import type { Race, User, WheelItem, LogEvent, Toast, Me, NostrPayload, GuessEvent } from './types'

const EMPTY_RACE: Race = { status: 'idle', raceId: null, hostId: null, hostName: '', names: [], seed: '', startAt: 0 }

// names come from other people's browsers, so check them before drawing anything
function raceLineup({ pubkey, body }: NostrPayload) {
  if (!Array.isArray(body.names) || body.names.length < 2) return null
  const names = body.names.slice(0, MAX_DUCKS).map((n: unknown) => String(n).slice(0, 24))
  return { raceId: String(body.raceId), hostId: pubkey, hostName: String(body.hostName ?? ''), names }
}

type Page = '' | 'awards' | 'friends'

export default function App() {
  useLang()
  const [me, setMe] = useState<Me | null>(() => JSON.parse(localStorage.getItem('drp_user') || 'null') as Me | null)
  const [users, setUsers] = useState<Map<string, User>>(new Map())
  const [people, setPeople] = useState<People>(new Map())
  const known = useRef(new Map<string, { name: string; emoji: string; at: number }>()) // the same, always current, with when they said so
  const [raceRaw, setRace] = useState<Race>(EMPTY_RACE)
  const race = useMemo(() => nameRace(raceRaw, people), [raceRaw, people])
  const [wheelEvents, setWheelEvents] = useState<LogEvent[]>([])
  const wheel = useMemo(() => nameWheel(foldWheel(wheelEvents), people), [wheelEvents, people])
  const [toasts, setToasts] = useState<Toast[]>([])
  const [guessEvents, setGuessEvents] = useState<GuessEvent[]>([])
  const guess = useMemo(() => nameGuess(foldGuess(guessEvents), people), [guessEvents, people])
  const [awardEvents, setAwardEvents] = useState<LogEvent[]>([])
  const awards = useMemo(() => nameAwards(foldAwards(awardEvents), people), [awardEvents, people])
  const [friendEvents, setFriendEvents] = useState<LogEvent[]>([])
  const friends = useMemo(() => nameFriends(foldFriends(friendEvents), people), [friendEvents, people])
  // full-screen games sit in browser history, so the phone's back button closes them too
  const [page, setPage] = useState<Page>(() => history.state?.page ?? '')
  const [voteEvents, setVoteEvents] = useState<LogEvent[]>([])
  const vote = useMemo(() => nameVote(foldVote(voteEvents), people), [voteEvents, people])
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('drp_theme')
    if (saved === 'dark' || saved === 'light') return saved
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })
  const calendar = useRef<HTMLDialogElement>(null)
  const profile = useRef<HTMLDialogElement>(null)
  const seen = useRef(new Set<string>())
  const backfill = useRef(true) // true until the initial relay backlog has been replayed
  const raceStamp = useRef(0) // created_at of the race message on show
  const clocks = useRef(new Map<string, number>()) // how far each player's clock is behind ours, in ms

  // apply + persist theme
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    localStorage.setItem('drp_theme', theme)
  }, [theme])

  useEffect(() => {
    const sync = () => setPage(history.state?.page ?? '')
    addEventListener('popstate', sync)
    return () => removeEventListener('popstate', sync)
  }, [])
  function openPage(next: Page) {
    if (page !== next) history.pushState({ page: next }, '')
    setPage(next)
  }

  // the host called a game off: take everyone else back to the main page
  const had = useRef({ awards: false, friends: false })
  useEffect(() => {
    const now = { awards: !!awards, friends: !!friends }
    const here = history.state?.page as Page
    if (here && had.current[here] && !now[here]) history.back()
    had.current = now
  }, [awards, friends])

  function pushToast(user: Toast['user'], was?: string) {
    const toast: Toast = { id: Date.now() + Math.random(), user, was }
    setToasts((prev) => [...prev.slice(-3), toast])
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== toast.id)), 4000)
  }

  // Every "I'm online" message carries the sender's name, and relays keep each person's
  // newest one, so it is also how a new name reaches everybody, late joiners included.
  function markOnline(ev: NostrPayload, joined: boolean) {
    const id = ev.pubkey
    const old = known.current.get(id)
    if (old && ev.created_at < old.at) return // an older message from a slower relay
    const name = String(ev.body.name ?? '').trim().slice(0, 24) || old?.name || '?'
    const emoji = String(ev.body.emoji ?? '').slice(0, 8) || '🙂'
    known.current.set(id, { name, emoji, at: ev.created_at })
    if (old?.name !== name || old.emoji !== emoji) setPeople((prev) => new Map(prev).set(id, { name, emoji }))
    // during backfill use the event's own timestamp (stale ones get pruned),
    // after connect use the local receive time so clock skew can't drop a real user
    const lastSeen = backfill.current ? ev.created_at : Math.floor(Date.now() / 1000)
    setUsers((prev) => new Map(prev).set(id, { id, name, emoji, lastSeen }))
    if (id === nostr.myPubkey || backfill.current) return
    if (old && old.name !== name) pushToast({ name, emoji }, old.name)
    else if (joined && ev.created_at > Date.now() / 1000 - 6) pushToast({ name, emoji })
  }

  function handleEvent(type: string, ev: NostrPayload) {
    if (seen.current.has(ev.id)) return
    seen.current.add(ev.id)
    const { body } = ev
    const age = Date.now() - ev.created_at * 1000
    // the quickest delivery seen so far is the best measure of someone's clock
    if (!backfill.current) clocks.current.set(ev.pubkey, Math.min(age, clocks.current.get(ev.pubkey) ?? Infinity))
    // Our own time for an action: now if it came straight away, else the sender's time put on our clock
    const sent = Number(body.ts) || ev.created_at * 1000
    const behind = clocks.current.get(ev.pubkey) ?? 0
    const held = backfill.current || age - behind > 3000 // stored earlier, or this phone was asleep
    const entry: LogEvent = { id: ev.id, pubkey: ev.pubkey, ts: sent, live: !backfill.current, at: held ? Math.min(Date.now(), sent + behind) : Date.now(), body }
    if (type.startsWith('race_')) {
      // the backlog arrives in any order, and two people may have hosted: the newest wins
      if (backfill.current && ev.created_at < raceStamp.current) return
      raceStamp.current = ev.created_at
    }

    if (type === 'join' || type === 'heartbeat') {
      markOnline(ev, type === 'join')
    } else if (type === 'wheel_spin' || type === 'wheel_set') {
      setWheelEvents((prev) => [...prev, { ...entry, body: { ...body, type } }])
    } else if (type === 'race_preview') {
      const lineup = raceLineup(ev)
      if (lineup) setRace({ ...EMPTY_RACE, ...lineup, status: 'lobby' })
    } else if (type === 'race_start') {
      // carries the whole race, so people who join halfway can watch it too
      const lineup = raceLineup(ev)
      if (!lineup || typeof body.seed !== 'string') return
      // A live start counts down from when it arrives, so phones with a wrong clock stay in
      // step. One that was held up (a phone that was asleep) joins the race where it is now.
      const startAt = held ? Number(body.startAt) + behind : Date.now() + COUNTDOWN_MS
      setRace({ ...lineup, status: 'racing', seed: body.seed, startAt, mismatch: body.v !== RACE_VERSION })
    } else if (type === 'race_reset') {
      setRace(EMPTY_RACE)
    } else if (type === 'award') {
      setAwardEvents((prev) => [...prev, entry])
    } else if (type === 'friend') {
      setFriendEvents((prev) => [...prev, entry])
    } else if (type === 'guess') {
      setGuessEvents((prev) => [...prev, { id: ev.id, pubkey: ev.pubkey, body }])
    } else if (type.startsWith('poll_')) {
      setVoteEvents((prev) => [...prev, { ...entry, body: { ...body, type } }])
    }
  }

  // connect + subscribe
  useEffect(() => {
    nostr.connect()
    const offConnected = nostr.on('connected', () => {
      // replay is done once the relay signals end-of-stored-events
      backfill.current = false
    })
    const types = ['join', 'heartbeat', 'wheel_spin', 'wheel_set', 'race_preview', 'race_start', 'race_reset', 'poll_create', 'poll_vote', 'poll_close', 'poll_toggle_anonymous', 'guess', 'award', 'friend']
    const fns = types.map((type) => nostr.on(type, (ev) => handleEvent(type, ev)))
    return () => {
      offConnected()
      fns.forEach((off) => off())
    }
  }, [])

  // heartbeat while joined
  useEffect(() => {
    if (!me) return
    const beat = () => nostr.publish('heartbeat', { name: me.name, emoji: me.emoji }, nostr.PRESENCE_KIND)
    const first = setTimeout(beat, 1500) // not in the same second as "join", which shares its slot
    const t = setInterval(beat, 15000)
    return () => {
      clearTimeout(first)
      clearInterval(t)
    }
  }, [me])

  // another tab of this browser is the same player: follow its name, or the two would fight over it
  useEffect(() => {
    const follow = (e: StorageEvent) => e.key === 'drp_user' && e.newValue && setMe(JSON.parse(e.newValue) as Me)
    addEventListener('storage', follow)
    return () => removeEventListener('storage', follow)
  }, [])

  // drop users who have stopped heartbeating (lastSeen older than OFFLINE_AFTER)
  useEffect(() => {
    const OFFLINE_AFTER = 40 // two missed heartbeats and a bit
    const t = setInterval(() => {
      const now = Date.now() / 1000
      setUsers((prev) => {
        const next = new Map<string, User>()
        for (const [id, u] of prev) if (now - u.lastSeen < OFFLINE_AFTER) next.set(id, u)
        return next.size === prev.size ? prev : next
      })
    }, 2000)
    return () => clearInterval(t)
  }, [])

  /** Join the party, or change name or piece later on. */
  function saveMe(name: string, emoji: string) {
    const u: Me = { id: nostr.myPubkey, name, emoji }
    localStorage.setItem('drp_user', JSON.stringify(u))
    setMe(u)
    nostr.publish(me ? 'heartbeat' : 'join', { name, emoji }, nostr.PRESENCE_KIND)
    profile.current?.close()
  }

  function lineUpDucks(names: string[]) {
    if (!names.length) nostr.publish('race_reset', {}, nostr.RACE_KIND)
    else nostr.publish('race_preview', { raceId: `${nostr.myPubkey.slice(0, 8)}-${Date.now()}`, hostName: me?.name ?? '', names }, nostr.RACE_KIND)
  }

  // also used for a rematch: same ducks, new seed
  function startRace() {
    if (race.hostId !== nostr.myPubkey || !race.names.length) return
    const { raceId, hostName, names } = race
    const seed = `${raceId}:${Math.random().toString(36).slice(2)}`
    nostr.publish('race_start', { raceId, hostName, names, seed, startAt: Date.now() + COUNTDOWN_MS, v: RACE_VERSION }, nostr.RACE_KIND)
  }

  function sendVote(type: string, data: Record<string, unknown>) {
    const ts = Math.max(Date.now(), ...voteEvents.map((e) => e.ts + 1))
    nostr.publish(type, { pollId: vote.poll?.pollId, ...data, ts })
  }

  function createPoll(title: string, topics: string[]) {
    sendVote('poll_create', {
      pollId: `${nostr.myPubkey.slice(0, 8)}-${Date.now()}`,
      title,
      topics,
      hostId: nostr.myPubkey,
      hostName: me?.name ?? 'Host',
      anonymous: false,
    })
  }

  function voteTopic(topic: string) {
    if (vote.poll && !vote.closed) sendVote('poll_vote', { topic })
  }

  function closePoll() {
    if (vote.poll) sendVote('poll_close', {})
  }

  function toggleAnonymous() {
    if (vote.poll) sendVote('poll_toggle_anonymous', { anonymous: !vote.anonymous })
  }

  function sendGuess(act: string, data: Record<string, unknown> = {}) {
    // ts orders the shared event log; never go below what we've already seen so a
    // client with a slow clock can't sort its reply before the event it reacted to
    const ts = Math.max(Date.now(), ...guessEvents.map((e) => e.body.ts + 1))
    nostr.publish('guess', { act, ts, gameId: guess?.gameId, ...data })
  }

  function sendAward(act: string, data: Record<string, unknown> = {}) {
    const ts = Math.max(Date.now(), ...awardEvents.map((e) => e.ts + 1))
    nostr.publish('award', { act, ts, showId: awards?.showId, ...data })
  }

  function sendFriend(act: string, data: Record<string, unknown> = {}) {
    const ts = Math.max(Date.now(), ...friendEvents.map((e) => e.ts + 1))
    nostr.publish('friend', { act, ts, gameId: friends?.gameId, ...data })
  }

  // Stored like game moves: prizes can run out, so late joiners need every spin, not just the last
  function sendWheel(type: 'wheel_spin' | 'wheel_set', data: Record<string, unknown>) {
    const ts = Math.max(Date.now(), ...wheelEvents.map((e) => e.ts + 1))
    nostr.publish(type, { ...data, ts })
  }

  const meProps: Me = { id: nostr.myPubkey, name: me?.name ?? '', emoji: me?.emoji ?? '' }

  const rise = (i: number) => ({
    initial: { opacity: 0, y: 30 },
    animate: { opacity: 1, y: 0 },
    transition: { type: 'spring' as const, stiffness: 120, damping: 18, delay: 0.08 * i },
  })

  return (
    <div className="relative min-h-screen overflow-x-clip">
      <div {...(page && { inert: '' })} className="relative mx-auto max-w-6xl px-3 pb-10 pt-4 sm:px-4 sm:pt-7">
        <header className="on-table mb-5 flex items-center gap-2 text-[color:var(--on-table)] sm:mb-7 sm:gap-3">
          <motion.h1
            className="mr-auto flex min-w-0 items-center gap-2 whitespace-nowrap text-[1.65rem] leading-none max-[359px]:text-[1.35rem] sm:gap-3 sm:text-5xl"
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
          >
            <span className="token h-10 w-10 text-2xl max-[389px]:hidden sm:h-14 sm:w-14 sm:text-4xl" aria-hidden>
              🥗
            </span>
            Party Tools
          </motion.h1>
          {me && (
            <button
              onClick={() => profile.current?.showModal()}
              aria-label={t('Change your name, {name}', { name: me.name })}
              className="hidden min-h-[2.9rem] items-center gap-2.5 rounded-full pr-2 text-lg font-bold decoration-2 underline-offset-4 hover:underline lg:flex"
            >
              <span className="token h-10 w-10 text-2xl">{me.emoji}</span>
              <span className="max-w-[14rem] truncate">{me.name}</span>
            </button>
          )}
          <Button
            tone="table"
            onClick={() => calendar.current?.showModal()}
            aria-label={t('Open the party calendar')}
            className="max-sm:w-[2.9rem] max-sm:!px-0"
          >
            <span className="text-[1.35rem]">📅</span>
            <span className="hidden sm:inline">{t('Calendar')}</span>
          </Button>
          <ThemeToggle theme={theme} onToggle={() => setTheme((cur) => (cur === 'dark' ? 'light' : 'dark'))} />
          <LangToggle />
        </header>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="min-w-0 space-y-6 lg:col-span-2">
            <motion.div {...rise(0)}>
              <GuessWho game={guess} me={meProps} onAct={sendGuess} />
            </motion.div>
            <motion.div {...rise(1)}>
              <FriendsCard game={friends} me={meProps} onOpen={() => openPage('friends')} />
            </motion.div>
            <motion.div {...rise(1)}>
              <AwardsCard show={awards} me={meProps} onOpen={() => openPage('awards')} />
            </motion.div>
            <motion.div {...rise(1)}>
              <DuckRace race={race} me={meProps} crowd={[...users.values()].map((u) => u.emoji)} onLineUp={lineUpDucks} onStart={startRace} />
            </motion.div>
            <motion.div {...rise(2)}>
              <WheelOfFortune
                wheel={wheel}
                onSetItems={(items: WheelItem[]) => sendWheel('wheel_set', { items })}
                onSpin={() => sendWheel('wheel_spin', { name: me?.name ?? '', emoji: me?.emoji ?? '' })}
              />
            </motion.div>
            <motion.div {...rise(3)}>
              <Voting
                vote={vote}
                me={meProps}
                people={people}
                onCreate={createPoll}
                onVote={voteTopic}
                onClose={closePoll}
                onToggleAnonymous={toggleAnonymous}
              />
            </motion.div>
          </div>
          <div className="order-first min-w-0 space-y-6 lg:order-none lg:sticky lg:top-6 lg:h-max">
            <motion.div {...rise(0)}>
              <RoomCard />
            </motion.div>
            <motion.div {...rise(1)}>
              <OnlineUsers users={users} onEdit={() => profile.current?.showModal()} />
            </motion.div>
          </div>
        </div>

        <footer className="mx-auto mt-10 max-w-lg text-center text-sm text-[color:var(--on-table-soft)]">
          {t('Only people with your room code share these games. Everything syncs live over Nostr, no sign-up needed.')}
          <p className="mt-2 font-bold text-[color:var(--on-table)]">{t('Designed by Phongpisut and Claude')}</p>
        </footer>
      </div>
      {me && (
        <>
          <AwardsPage open={page === 'awards'} show={awards} me={meProps} users={users} onAct={sendAward} onClose={() => history.back()} />
          <FriendsPage open={page === 'friends'} game={friends} me={meProps} users={users} onAct={sendFriend} onClose={() => history.back()} />
        </>
      )}
      {/* these would cover a full-screen game */}
      {!page && (
        <>
          <Notices items={[awardsNotice(awards, meProps, users, () => openPage('awards')), friendsNotice(friends, meProps, users, () => openPage('friends'))]} />
          <Toasts toasts={toasts} />
        </>
      )}
      <Sheet ref={calendar} label={t('Party calendar')}>
        <Calendar />
        <Button tone="plain" onClick={() => calendar.current?.close()} className="mt-4 w-full">
          {t('Close')}
        </Button>
      </Sheet>
      <Sheet ref={profile} label={t('Change name')}>
        <h2 className="text-2xl">{t('Change name')}</h2>
        <p className="mb-4 mt-1 text-soft">{t('Everyone in the room sees your new name right away, in running games too.')}</p>
        {/* starts from the current name again after every change */}
        {me && <ProfileForm key={me.name + me.emoji} start={me} submitLabel={t('Save')} onSubmit={saveMe} />}
        <Button tone="plain" onClick={() => profile.current?.close()} className="mt-3 w-full">
          {t('Cancel')}
        </Button>
      </Sheet>
      {!me && <JoinModal onSubmit={saveMe} />}
    </div>
  )
}
