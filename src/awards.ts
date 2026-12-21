import type { Key } from './i18n'
import type { LogEvent } from './types'

// The host's ready-made awards. Only the id is sent, so everyone reads them in their own language.
export const PRESETS: { id: string; icon: string; name: Key; hint: Key }[] = [
  { id: 'dad', icon: '🧢', name: 'Certified Group Dad', hint: 'Drives, pays first, makes bad jokes' },
  { id: 'mom', icon: '🧣', name: 'Mother of the Pack', hint: 'Have you eaten? Did you bring a jacket?' },
  { id: 'deal', icon: '🤝', name: 'The Deal Whisperer', hint: 'Could talk a wall into a discount' },
  { id: 'vent', icon: '🌋', name: 'Volcano of the Year', hint: 'Said “I’m fine”, then vented for an hour' },
  { id: 'yes', icon: '🙋', name: 'Says Yes to Everything', hint: 'First to arrive, last to leave' },
  { id: 'quest', icon: '🧭', name: 'Side Quest Legend', hint: 'Went out for coffee, came back with a story' },
  { id: 'work', icon: '☕', name: 'Powered by Deadlines', hint: 'Answers emails in their sleep' },
  { id: 'drama', icon: '🍿', name: 'Front Row for Drama', hint: 'Already knows. Already has screenshots' },
  { id: 'mouth', icon: '🗯️', name: 'Mouth Faster Than Brain', hint: 'Said it first, thought about it later' },
  { id: 'okay', icon: '🤨', name: 'Are You Okay Though?', hint: 'We love you. We also have questions' },
  { id: 'cute', icon: '🧸', name: 'Too Cute to Stay Mad At', hint: 'Gets away with everything' },
  { id: 'ghost', icon: '👻', name: 'Gone Without a Trace', hint: 'Last seen: three months ago' },
  { id: 'late', icon: '🛵', name: 'On My Way (Still in Bed)', hint: 'Five minutes away since noon' },
  { id: 'food', icon: '🍜', name: 'The Bottomless Stomach', hint: 'Finishes theirs, then yours' },
  { id: 'photo', icon: '📸', name: 'Takes 100 Photos, Sends None', hint: 'The album is coming. Any year now' },
  { id: 'best', icon: '🏆', name: 'Friend of the Year', hint: 'The one we would all call first' },
]

export const MAX_PEOPLE = 30
export const MAX_AWARDS = 24
const STALE_MS = 10 * 60 * 1000 // someone else may start over once a show has sat untouched this long

export interface Nominee {
  id?: string // someone from the room; names the host typed have none
  name: string
  emoji: string
}
/** Either a preset (id) or the host's own words (label). */
export interface Award {
  id: string
  label: string
}
export interface AwardShow {
  showId: string
  hostId: string
  hostName: string
  people: Nominee[]
  awards: Award[]
  /** voter -> index into people, one per award */
  ballots: Record<string, number[]>
  /** who sent each ballot, by the same key */
  voters: Record<string, Nominee>
  hideVoters: boolean // the summary shows vote counts but not who cast them
  phase: 'voting' | 'stage' | 'done'
  step: number // award on stage
  live: boolean // the current step began while we were watching, so play the drumroll
  lastTs: number
}

const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)

// Same idea as Who Am I?: everyone replays one list of actions, ordered by the sender's ts.
export function foldAwards(events: LogEvent[]): AwardShow | null {
  let s: AwardShow | null = null
  for (const { pubkey, live, ts, body: b } of [...events].sort((x, y) => x.ts - y.ts || (x.id < y.id ? -1 : 1))) {
    if (b.act === 'create') {
      if (s && s.phase !== 'done' && pubkey !== s.hostId && ts - s.lastTs < STALE_MS) continue
      if (!Array.isArray(b.people) || !Array.isArray(b.awards)) continue
      const people: Nominee[] = b.people.slice(0, MAX_PEOPLE).map((p: any) => ({ ...(p?.id && { id: text(p.id, 64) }), name: text(p?.name, 24), emoji: text(p?.emoji, 8) || '🙂' }))
      const awards: Award[] = b.awards.slice(0, MAX_AWARDS).map((a: any) => ({ id: text(a?.id, 12), label: text(a?.label, 48) }))
      if (people.length < 2 || !awards.length) continue
      s = {
        showId: text(b.showId, 40),
        hostId: pubkey,
        hostName: text(b.hostName, 24),
        people,
        awards,
        ballots: {},
        voters: {},
        hideVoters: b.hideVoters !== false, // shows from before this choice never named anyone
        phase: 'voting',
        step: 0,
        live,
        lastTs: ts,
      }
      continue
    }
    if (!s || b.showId !== s.showId) continue
    const isHost = pubkey === s.hostId
    if (b.act === 'ballot') {
      const max = s.people.length
      if (s.phase !== 'voting' || !Array.isArray(b.picks) || b.picks.length !== s.awards.length) continue
      if (!b.picks.every((p: unknown) => Number.isInteger(p) && Number(p) >= 0 && Number(p) < max)) continue
      s.ballots[pubkey] = b.picks
      s.voters[pubkey] = { id: pubkey, name: text(b.name, 24), emoji: text(b.emoji, 8) || '🙂' }
    } else if (b.act === 'start' && isHost && s.phase === 'voting') {
      s.phase = 'stage'
      s.live = live
    } else if (b.act === 'next' && isHost && s.phase === 'stage' && b.step === s.step) {
      // quoting the step means a double tap can't skip an award
      s.step++
      s.live = live
      if (s.step >= s.awards.length) s.phase = 'done'
    } else if (b.act === 'close' && (isHost || s.phase === 'done')) {
      s = null
      continue
    } else continue
    s.lastTs = ts
  }
  return s
}

/** Who won an award, and how many votes each person got for it. Equal votes share it. */
export function winnersOf(show: AwardShow, award: number): { winners: number[]; votes: number; total: number; tally: number[] } {
  const tally = show.people.map(() => 0)
  const ballots = Object.values(show.ballots)
  for (const picks of ballots) tally[picks[award]]++
  const votes = Math.max(...tally)
  return { winners: votes ? tally.flatMap((v, i) => (v === votes ? [i] : [])) : [], votes, total: ballots.length, tally }
}
