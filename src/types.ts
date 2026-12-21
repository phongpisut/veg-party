// Shared domain types for the Party Tools app.

export interface Race {
  status: 'idle' | 'lobby' | 'racing'
  raceId: string | null
  hostId: string | null
  hostName: string
  names: string[]
  seed: string // decides everything that happens in the race
  startAt: number
  mismatch?: boolean // the host's page runs a different version of the race rules
}

export interface WheelItem {
  label: string
  color: string
  count?: number // how many times it can be won; no count means no limit
}

// one stored action; games replay these in ts order
export interface LogEvent {
  id: string
  pubkey: string
  ts: number
  live: boolean // happened while we were watching
  at: number // when it happened, on this device's clock
  body: any
}

export interface WheelSpin {
  id: string
  by: string // who spun
  name: string
  emoji: string
  live: boolean
  prize: string
  index: number // which prize, as an index into the wheel's items
  slots: number[] // the prizes that were on the wheel for this spin
  before: number[] // how many of each prize were left going in
}

export interface WheelGame {
  items: WheelItem[]
  left: number[] // same order as items; Infinity means no limit
  slots: number[] // the prizes drawn on the wheel right now
  rotation: number
  spins: WheelSpin[]
}

export interface User {
  id: string
  name: string
  emoji: string
  lastSeen: number
}

export interface Poll {
  pollId: string
  title: string
  topics: string[]
  hostId: string
  hostName: string
  anonymous: boolean
}

export interface VoteState {
  poll: Poll | null
  votes: Map<string, string>
  closed: boolean
  anonymous: boolean
}

export interface Toast {
  id: number
  user: { name: string; emoji: string }
  was?: string // the old name, when someone changed it
}

export interface Me {
  id: string
  name: string
  emoji: string
}

export interface NostrPayload {
  id: string
  pubkey: string
  created_at: number
  body: any
}

export interface Note {
  text: string
  ts: number
}

export type NoteMap = Record<string, Note>

export interface Seat {
  id: string
  name: string
  emoji: string
}

export type GuessPhase = 'lobby' | 'writing' | 'playing' | 'done'

export interface GuessGame {
  gameId: string
  hostId: string
  hostName: string
  rounds: number
  phase: GuessPhase
  seats: Seat[]
  names: Record<string, string> // seat id -> the secret name stuck on their forehead
  current: number // seat index whose turn it is
  round: number
  turn: number // turn counter; end_turn/solved must quote it so duplicates are ignored
  solved: string[] // seat ids in the order they guessed right
  solvedRound: Record<string, number>
  lastTs: number
}

export interface GuessEvent {
  id: string
  pubkey: string
  body: any
}
