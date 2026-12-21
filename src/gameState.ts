import type { LogEvent, VoteState, WheelGame, WheelItem } from './types'

// Deterministic wheel target from a nostr event id so every client lands on the same segment.
export function segmentFromId(id: string, n: number): number {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h) % n
}

// Default wheel-of-fortune segments. This is just the starting set — clients can
// customize their own list and sync it to everyone via the `wheel_set` event.
export const DEFAULT_WHEEL: WheelItem[] = [
  { label: '🍀 Lucky', color: '#34d399' },
  { label: '🎁 Gift', color: '#f472b6' },
  { label: '🌸 Bloom', color: '#fbbf24' },
  { label: '💰 Bonus', color: '#38bdf8' },
  { label: '🔥 Hot', color: '#fb7185' },
  { label: '⭐ Star', color: '#a78bfa' },
  { label: '🎈 Pop', color: '#fde047' },
  { label: '💎 Gem', color: '#2dd4bf' },
]

const SPARE_COLORS = ['#34d399', '#f472b6', '#fbbf24', '#38bdf8', '#fb7185', '#a78bfa', '#a3e635', '#2dd4bf']
export const randomWheelColor = () => SPARE_COLORS[Math.floor(Math.random() * SPARE_COLORS.length)]

export const MAX_PRIZES = 24
export const MAX_COUNT = 99

// prize lists come from other people's browsers, so check them before drawing anything
function cleanItems(raw: unknown): WheelItem[] | null {
  if (!Array.isArray(raw) || raw.length < 2) return null
  return raw.slice(0, MAX_PRIZES).map((it) => {
    const count = Math.floor(Number(it?.count))
    return {
      label: String(it?.label ?? '').slice(0, 40),
      color: /^(#[0-9a-f]{3,8}|hsl\([\d .%]+\))$/i.test(it?.color) ? it.color : '#a78bfa',
      ...(count >= 1 && { count: Math.min(MAX_COUNT, count) }),
    }
  })
}

const inStock = (left: number[]) => left.map((_, i) => i).filter((i) => left[i] > 0)

// Every client replays the same list of spins and prize changes, in the same order,
// so they all agree on who won what and how many of each prize are left.
export function foldWheel(events: LogEvent[]): WheelGame {
  const fill = (items: WheelItem[]) => items.map((it) => it.count ?? Infinity)
  const g: WheelGame = { items: DEFAULT_WHEEL, left: fill(DEFAULT_WHEEL), slots: DEFAULT_WHEEL.map((_, i) => i), rotation: 0, spins: [] }
  for (const { id, pubkey, live, body } of [...events].sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1))) {
    if (body.type === 'wheel_set') {
      const items = cleanItems(body.items)
      if (!items) continue
      g.items = items
      g.left = fill(items)
      g.slots = inStock(g.left)
      continue
    }
    const slots = inStock(g.left)
    if (!slots.length) continue // everything has been won
    const at = segmentFromId(id, slots.length)
    // turn on from the current angle until this slice's middle is under the pointer
    const target = (360 - ((at + 0.5) / slots.length) * 360) % 360
    g.rotation += 1440 + target - (g.rotation % 360)
    const index = slots[at]
    g.spins.push({ id, by: pubkey, live, name: String(body.name ?? ''), emoji: String(body.emoji ?? ''), prize: g.items[index].label, index, slots, before: g.left })
    g.left = g.left.map((v, i) => (i === index ? v - 1 : v))
    g.slots = slots // a prize that just ran out leaves the wheel at the next spin
  }
  return g
}

/** The latest vote, replayed in order so every screen and every late joiner agrees. */
export function foldVote(events: LogEvent[]): VoteState {
  let v: VoteState = { poll: null, votes: new Map(), closed: false, anonymous: false }
  for (const { pubkey, body: b } of [...events].sort((x, y) => x.ts - y.ts || (x.id < y.id ? -1 : 1))) {
    if (b.type === 'poll_create') {
      if (Array.isArray(b.topics)) v = { poll: b, votes: new Map(), closed: false, anonymous: !!b.anonymous }
    } else if (!v.poll || v.poll.pollId !== b.pollId) continue
    else if (b.type === 'poll_vote') {
      if (!v.closed) v.votes.set(pubkey, b.topic)
    } else if (b.type === 'poll_close') v.closed = true
    else if (b.type === 'poll_toggle_anonymous') v.anonymous = !!b.anonymous
  }
  return v
}
