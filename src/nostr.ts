import { SimplePool, finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools'
import { isoDate } from './dates'

// Default free public relays (primary + alternates). Users can add backup
// relays at runtime; those are kept in localStorage and folded in here.
export const RELAYS = [
  'wss://nos.lol',
  'wss://relay.primal.net',
  'wss://nostr.mom',
  'wss://nostr-01.yakihonne.com',
]
export const RELAY = RELAYS[0]
// Only read, for rooms made before votes and notes moved to MOVE_KIND. It is a
// latest-only kind: relays keep just each user's newest event per room.
export const GAME_KIND = 31337
// Everything late joiners must be able to replay goes on a regular (stored) kind.
export const MOVE_KIND = 7331
// "I'm online" pings, also latest-only but in their own slot: relays refuse the
// second of two same-second events in one slot, so a ping could drop a real action.
export const PRESENCE_KIND = 31338
// Races get their own latest-only slot too, so a wheel spin or poll during a race
// can't wipe it from the relays before a late joiner has fetched it.
export const RACE_KIND = 31339
// Channel tag = build-time base (VITE_GAME_TAG, one per deployed environment)
// + the room code, so only people sharing the same invite code sync together.
const BASE_TAG: string = import.meta.env.VITE_GAME_TAG || 'duck-river-party-v2'

const ROOM_KEY = 'drp_room'
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ' // no I/L/O lookalikes
const pad = (n: number | string) => String(n).padStart(2, '0')

// Room codes are a date plus 1-3 letters or digits, e.g. 21-12-2026#VEG: easy to
// say out loud, and anyone can make one up. Not secret by design.
export const cleanSuffix = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3)
/** Code from a YYYY-MM-DD date and its letters, or '' while either is incomplete. */
export function makeRoom(iso: string, suffix: string): string {
  const [y, m, d] = iso.split('-')
  const letters = cleanSuffix(suffix)
  return d && letters ? `${d}-${m}-${y}#${letters}` : ''
}
// Accepts 21-12-2026#VEG with any separators, since links spell the # as a dash
function parseRoom(raw: string): string {
  const [, d, m, y, letters] = /^(\d{1,2})\D(\d{1,2})\D(\d{4})[^A-Z0-9]*([A-Z0-9]{1,3})$/i.exec(raw.trim()) ?? []
  if (!d || +d < 1 || +d > 31 || +m < 1 || +m > 12) return ''
  return makeRoom(`${y}-${pad(m)}-${pad(d)}`, letters)
}
const newRoom = () =>
  makeRoom(isoDate(new Date()), Array.from({ length: 3 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join(''))
// last room this browser was in, unless its date has passed
function savedRoom(): string {
  const room = parseRoom(localStorage.getItem(ROOM_KEY) || '')
  const [d, m, y] = room.split(/[-#]/)
  return room && `${y}-${m}-${d}` >= isoDate(new Date()) ? room : ''
}
const roomQuery = (room: string) => `?room=${room.replace('#', '-')}`

// URL ?room= wins (invite links; a hand-typed ?room=21-12-2026#VEG puts the
// letters in the hash), then the saved room, else a fresh one for today
export const ROOM: string =
  parseRoom((new URLSearchParams(location.search).get('room') || '') + location.hash) || savedRoom() || newRoom()
localStorage.setItem(ROOM_KEY, ROOM)
export const inviteLink = () => `${location.origin}${location.pathname}${roomQuery(ROOM)}`
history.replaceState(history.state, '', inviteLink())
export const GAME_TAG = `${BASE_TAG}:${ROOM}`
export function goToRoom(room: string): void {
  if (room && room !== ROOM) location.search = roomQuery(room) // reload: all shared state is per room
}
export const createRoom = () => goToRoom(newRoom())

const EXTRA_KEY = 'drp_extra_relays'
let extraRelays: string[] = []
try {
  extraRelays = JSON.parse(localStorage.getItem(EXTRA_KEY) || '[]') as string[]
} catch {
  extraRelays = []
}
export const getRelays = () => [...RELAYS, ...extraRelays]

export function addRelay(urlRaw: string): boolean {
  const url = urlRaw.trim().replace(/\/$/, '')
  if (!/^wss?:\/\/.+/.test(url) || getRelays().includes(url)) return false
  extraRelays = [...extraRelays, url]
  localStorage.setItem(EXTRA_KEY, JSON.stringify(extraRelays)) // persist before use
  return true
}

export function removeRelay(url: string): void {
  if (extraRelays.includes(url)) {
    extraRelays = extraRelays.filter((u) => u !== url)
    localStorage.setItem(EXTRA_KEY, JSON.stringify(extraRelays))
  }
}

// ---- event bus (shared pub/sub used by App, Calendar, Voting, etc.) ----
const EVENTS = new EventTarget()
export const on = (type: string, fn: (payload: any) => void) => {
  const handler = (e: Event) => fn((e as CustomEvent).detail)
  EVENTS.addEventListener(type, handler)
  return () => EVENTS.removeEventListener(type, handler)
}
export const emit = (type: string, payload: any) =>
  EVENTS.dispatchEvent(new CustomEvent(type, { detail: payload }))

// ---- keys ----
const SK_KEY = 'drp_secret_key'
function loadKey(): { hex: string; bytes: Uint8Array } {
  let hex = localStorage.getItem(SK_KEY)
  if (!hex) {
    const sk = generateSecretKey()
    hex = Array.from(sk)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
    localStorage.setItem(SK_KEY, hex)
  }
  const bytes = Uint8Array.from((hex.match(/.{2}/g) ?? []).map((h) => parseInt(h, 16)))
  return { hex, bytes }
}
const { bytes: skBytes } = loadKey()
export const myPubkey = getPublicKey(skBytes)

// ---- connection: one subscription per relay, each looked after on its own ----
const FILTER = { kinds: [GAME_KIND, MOVE_KIND, PRESENCE_KIND, RACE_KIND], '#d': [GAME_TAG] }
const PAGE = 100 // relays cap how much they send at once (often 500); this many means there may be more
const RETRY_MS = 4000
const GIVE_UP_MS = 10 * 60 * 1000

// nostr-tools types are awkward here, so the pool stays loosely typed. Pinging notices
// connections that died quietly. Its own reconnect is off: it skips messages that were
// sent before the last one we saw but arrived later, and it drops a relay that was down at the start.
const makePool = (): any => new SimplePool({ enablePing: true } as any)
let pool = makePool()
let generation = 0 // goes up with every fresh start, so older subscriptions stop retrying

function receive(ev: any) {
  let body
  try {
    body = JSON.parse(ev.content)
  } catch {
    return
  }
  emit(body?.type ?? 'unknown', { id: ev.id, pubkey: ev.pubkey, created_at: ev.created_at, body })
}

/** Start over: drop every connection, reconnect, and fetch the whole room again (listeners skip what they've seen). */
export function connect(): void {
  const gen = ++generation
  pool.destroy?.()
  pool = makePool()
  const waiting = new Set(getRelays())
  let reached = false
  for (const url of getRelays())
    listen(url, gen, 0, (ok) => {
      waiting.delete(url)
      reached ||= ok
      if (reached && !waiting.size) emit('connected', { relay: url })
    })
}

function listen(url: string, gen: number, tries: number, settled: (ok: boolean) => void) {
  const startedAt = Date.now()
  let backlog = 0
  let oldest = Infinity
  let caughtUp = false
  let closed = false
  pool.subscribeMany([url], FILTER, {
    onevent(ev: any) {
      if (!caughtUp) {
        backlog++
        oldest = Math.min(oldest, ev.created_at)
      }
      receive(ev)
    },
    async oneose() {
      caughtUp = true
      await null // a failed connection reports this too, just before onclose
      if (!closed && backlog >= PAGE) await fetchOlder(url, gen, oldest)
      if (gen !== generation) return
      settled(!closed)
      if (!closed) flush()
    },
    onclose() {
      closed = true
      if (gen !== generation) return
      const attempt = Date.now() - startedAt > 30000 ? 0 : tries
      setTimeout(() => gen === generation && listen(url, gen, attempt + 1, settled), Math.min(1000 * 2 ** attempt, 15000))
    },
  })
}

/** Page back through a room with more history than the relay sends in one go. */
async function fetchOlder(url: string, gen: number, until: number) {
  while (gen === generation) {
    const events: any[] = await pool.querySync([url], { ...FILTER, until }, { maxWait: 4000 })
    events.forEach(receive)
    const oldest = Math.min(...events.map((e) => e.created_at))
    if (events.length < PAGE || oldest >= until) return
    until = oldest
  }
}

// A phone that was asleep or lost signal can hold connections that only look alive
let hiddenAt = 0
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now()
  else if (Date.now() - hiddenAt > 15000) connect()
})
addEventListener('online', connect)

// ---- sending: anything no relay has confirmed is kept and tried again ----
const outbox = new Map<string, any>()
const sending = new Set<string>()
async function send(event: any) {
  if (sending.has(event.id)) return
  sending.add(event.id)
  const results = await Promise.allSettled(pool.publish(getRelays(), event))
  sending.delete(event.id)
  if (results.some((r) => r.status === 'fulfilled') || Date.now() / 1000 - event.created_at > GIVE_UP_MS / 1000) outbox.delete(event.id)
}
const flush = () => outbox.forEach(send)
setInterval(flush, RETRY_MS)

const lastStamp = new Map<number, number>() // newest created_at sent, per latest-only kind
export function publish(type: string, body: Record<string, any>, kind = MOVE_KIND): void {
  const content = JSON.stringify({ type, ...body })
  const latestOnly = kind >= 30000
  // relays refuse a second event with the same timestamp in a latest-only slot
  const created_at = Math.max(Math.floor(Date.now() / 1000), latestOnly ? (lastStamp.get(kind) ?? 0) + 1 : 0)
  if (latestOnly) lastStamp.set(kind, created_at)
  const event = finalizeEvent(
    {
      kind,
      created_at,
      tags: [
        ['d', GAME_TAG],
        ['t', type],
      ],
      content,
    },
    skBytes,
  )
  // Apply locally immediately (relay will re-deliver; callers dedupe by id).
  emit(type, {
    id: event.id,
    pubkey: myPubkey,
    created_at: event.created_at,
    body: JSON.parse(content),
  })
  if (latestOnly) for (const old of outbox.values()) if (old.kind === kind) outbox.delete(old.id) // replaced by this one
  // "I'm online" goes out again in a few seconds anyway
  if (kind !== PRESENCE_KIND) outbox.set(event.id, event)
  send(event)
}
