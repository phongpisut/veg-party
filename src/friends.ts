import type { Key } from './i18n'
import { rng, shuffled } from './duckRace'
import type { LogEvent } from './types'

// Know Your Friend: everyone answers the same five questions about themselves, then
// the room guesses who wrote what. {a} and {b} become two people from the room.
export const QUESTIONS: { id: string; icon: string; text: Key }[] = [
  { id: 'color', icon: '🎨', text: 'Which colour do you like most?' },
  { id: 'food', icon: '🍛', text: 'Which food could you eat every single day?' },
  { id: 'drown', icon: '🛟', text: 'If {a} and {b} were both drowning, who would you save?' },
  { id: 'hate', icon: '😤', text: 'What do you hate the most?' },
  { id: 'kid', icon: '🚀', text: 'What did you want to be when you were a kid?' },
  { id: 'talent', icon: '🤹', text: 'What is your most useless talent?' },
  { id: 'wake', icon: '⏰', text: 'What is the first thing you do when you wake up?' },
  { id: 'song', icon: '🎤', text: 'Which song do you always sing at karaoke?' },
  { id: 'lottery', icon: '💸', text: 'You win the lottery. What do you buy first?' },
  { id: 'fear', icon: '🫣', text: 'What are you secretly afraid of?' },
  { id: 'never', icon: '🤢', text: 'Which food will you never eat?' },
  { id: 'trip', icon: '🏝️', text: 'Where is your dream holiday?' },
  { id: 'lose', icon: '🔑', text: 'What do you lose all the time?' },
  { id: 'animal', icon: '🦥', text: 'If you were an animal, which one would you be?' },
  { id: 'search', icon: '🔎', text: 'What did you last search for on your phone?' },
  { id: 'work', icon: '🫠', text: 'What do you do when you should be working?' },
  { id: 'movie', icon: '🎬', text: 'Which movie or series can you watch again and again?' },
  { id: 'drink', icon: '🧋', text: 'What do you always order at a café?' },
  { id: 'power', icon: '🦸', text: 'Which superpower would you pick?' },
  { id: 'habit', icon: '🙈', text: 'What is your worst habit?' },
  { id: 'debt', icon: '🧾', text: '{a} borrowed your money and went quiet. What do you do?' },
  { id: 'spend', icon: '🛍️', text: 'What do you spend way too much money on?' },
  { id: 'late', icon: '🐌', text: 'What is your excuse when you are late?' },
  { id: 'island', icon: '🥥', text: 'You are stuck on an island. Which one thing do you bring?' },
  { id: 'cry', icon: '😭', text: 'What makes you cry every time?' },
  { id: 'zombie', icon: '🧟', text: 'Zombies are coming. Do you take {a} or {b} with you, and why?' },
  { id: 'word', icon: '💬', text: 'Which word do you say far too often?' },
  { id: 'type', icon: '💘', text: 'Describe your type in three words.' },
  { id: 'ghost', icon: '🫥', text: 'You are invisible for one day. What do you do?' },
  { id: 'crazy', icon: '🤪', text: 'What is the craziest thing you have ever done?' },
]

export const PER_GAME = 5
export const MIN_PLAYERS = 3 // with two, the answer is always the other one
export const GUESS_SECONDS = 15
export const REVEAL_SECONDS = 8 // then the host's page turns the next card
export const MAX_ANSWER = 80
const STALE_MS = 10 * 60 * 1000

export interface Player {
  id: string
  name: string
  emoji: string
  answers: string[] // same order as the game's questions
}
/** One answer on the table: whose it is, and which of the questions it answers. */
export interface Card {
  who: string
  q: number
}
export interface FriendGame {
  gameId: string
  hostId: string
  hostName: string
  questions: string[] // ids
  names: string[] // people from the room who fill {a} and {b}
  nameIds: string[]
  players: Player[]
  phase: 'answering' | 'playing' | 'done'
  deck: Card[]
  round: number
  roundAt: number // when the card was turned, on this device's clock
  roundTs: number
  guesses: Record<string, string>[] // per round: guesser -> who they picked
  live: boolean // the latest step happened while we were watching
  lastTs: number
}

const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)

/** What the host sends to open a game: five random questions, and two names for the silly ones. */
export function dealQuestions(room: { id: string; name: string }[]): { questions: string[]; names: string[]; nameIds: string[] } {
  const two = shuffled(room.filter((p, i) => room.findIndex((x) => x.name === p.name) === i), Math.random).slice(0, 2)
  const usable = QUESTIONS.filter((q) => two.length === 2 || !q.text.includes('{'))
  return { questions: shuffled(usable, Math.random).slice(0, PER_GAME).map((q) => q.id), names: two.map((p) => p.name), nameIds: two.map((p) => p.id) }
}

// Same idea as the other games: everyone replays one list of actions, ordered by the sender's ts.
export function foldFriends(events: LogEvent[]): FriendGame | null {
  let g: FriendGame | null = null
  for (const { id, pubkey, live, ts, at, body: b } of [...events].sort((x, y) => x.ts - y.ts || (x.id < y.id ? -1 : 1))) {
    if (b.act === 'create') {
      if (g && g.phase !== 'done' && pubkey !== g.hostId && ts - g.lastTs < STALE_MS) continue
      const questions = Array.isArray(b.questions) ? b.questions.filter((q: unknown) => QUESTIONS.some((x) => x.id === q)) : []
      if (!questions.length) continue
      g = {
        gameId: text(b.gameId, 40),
        hostId: pubkey,
        hostName: text(b.hostName, 24),
        questions: questions.slice(0, PER_GAME),
        names: Array.isArray(b.names) ? b.names.slice(0, 2).map((n: unknown) => text(n, 24)) : [],
        nameIds: Array.isArray(b.nameIds) ? b.nameIds.slice(0, 2).map((n: unknown) => text(n, 64)) : [],
        players: [],
        phase: 'answering',
        deck: [],
        round: 0,
        roundAt: 0,
        roundTs: 0,
        guesses: [],
        live,
        lastTs: ts,
      }
      continue
    }
    if (!g || b.gameId !== g.gameId) continue
    const isHost = pubkey === g.hostId
    const mine = g.players.findIndex((p) => p.id === pubkey)
    if (b.act === 'join') {
      if (g.phase === 'done' || !Array.isArray(b.answers)) continue
      const answers = g.questions.map((_, i) => text(b.answers[i], MAX_ANSWER))
      if (answers.some((a) => !a)) continue
      const player = { id: pubkey, name: text(b.name, 24), emoji: text(b.emoji, 8) || '🙂', answers }
      if (g.phase === 'answering') {
        if (mine >= 0) g.players[mine] = player
        else g.players.push(player)
      } else if (mine < 0) {
        // joined halfway: they can guess right away, and their own card goes to the bottom of the deck
        g.players.push(player)
        g.deck.push({ who: pubkey, q: g.deck.length % g.questions.length })
      } else continue
    } else if (b.act === 'start' && isHost && g.phase === 'answering' && g.players.length >= MIN_PLAYERS) {
      // one card each, so everyone gets the same number of guesses; the event id is the shuffle
      const rand = rng(id)
      const qs = shuffled(g.questions.map((_, i) => i), rand)
      g.deck = shuffled(g.players.map((p) => p.id), rand).map((who, i) => ({ who, q: qs[i % qs.length] }))
      Object.assign(g, { phase: 'playing', round: 0, roundAt: at, roundTs: ts, live })
    } else if (b.act === 'guess' && g.phase === 'playing' && b.round === g.round && mine >= 0) {
      const { who } = g.deck[g.round]
      if (who === pubkey || b.who === pubkey || !g.players.some((p) => p.id === b.who)) continue
      ;(g.guesses[g.round] ??= {})[pubkey] = b.who
    } else if (b.act === 'next' && g.phase === 'playing' && b.round === g.round) {
      // quoting the round means two taps can't skip a card. If the host has gone quiet, any player may.
      if (!isHost && (mine < 0 || ts - g.roundTs < (GUESS_SECONDS + REVEAL_SECONDS + 5) * 1000)) continue
      Object.assign(g, { round: g.round + 1, roundAt: at, roundTs: ts, live })
      if (g.round >= g.deck.length) g.phase = 'done'
    } else if (b.act === 'close' && (isHost || g.phase === 'done')) {
      g = null
      continue
    } else continue
    g.lastTs = ts
  }
  return g
}

export const playerOf = (g: FriendGame, id: string) => g.players.find((p) => p.id === id)
export const answerOn = (g: FriendGame, card: Card) => playerOf(g, card.who)?.answers[card.q] ?? ''
const plain = (s: string) => s.toLowerCase().replace(/[\s.!?]+/g, ' ').trim()

/** Did this pick get the card right? Someone who wrote the very same answer counts too. */
export function isRight(g: FriendGame, card: Card, pick: string): boolean {
  return pick === card.who || plain(playerOf(g, pick)?.answers[card.q] ?? '') === plain(answerOn(g, card))
}

/** Best guesser first; equal scores share a place. */
export function leaderboard(g: FriendGame): { player: Player; right: number; place: number }[] {
  const rows = g.players
    .map((player) => ({ player, right: g.deck.filter((c, i) => g.guesses[i]?.[player.id] && isRight(g, c, g.guesses[i][player.id])).length }))
    .sort((a, b) => b.right - a.right)
  return rows.map((r) => ({ ...r, place: rows.findIndex((x) => x.right === r.right) + 1 }))
}
