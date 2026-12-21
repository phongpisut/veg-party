import type { AwardShow } from './awards'
import type { FriendGame } from './friends'
import type { GuessGame, Race, VoteState, WheelGame } from './types'

export interface Person {
  name: string
  emoji: string
}
/** Everyone ever seen in the room, by pubkey, under the name they use now. */
export type People = Map<string, Person>

// Games remember the name someone had when they joined. These swap in today's name just
// before drawing, so a rename shows everywhere at once and no game has to handle it.
const now = <T extends Person & { id?: string }>(p: T, people: People): T => ({ ...p, ...people.get(p.id ?? '') })
const host = <T extends { hostId: string | null; hostName: string }>(g: T, people: People): T => ({
  ...g,
  hostName: people.get(g.hostId ?? '')?.name ?? g.hostName,
})

export const nameGuess = (g: GuessGame | null, people: People) => g && { ...host(g, people), seats: g.seats.map((s) => now(s, people)) }
export const nameAwards = (s: AwardShow | null, people: People) =>
  s && {
    ...host(s, people),
    people: s.people.map((p) => now(p, people)),
    voters: Object.fromEntries(Object.entries(s.voters).map(([id, p]) => [id, now(p, people)])),
  }
export const nameFriends = (g: FriendGame | null, people: People) =>
  g && { ...host(g, people), players: g.players.map((p) => now(p, people)), names: g.names.map((n, i) => people.get(g.nameIds[i])?.name ?? n) }
export const nameWheel = (w: WheelGame, people: People): WheelGame => ({ ...w, spins: w.spins.map((s) => ({ ...s, ...people.get(s.by) })) })
export const nameVote = (v: VoteState, people: People): VoteState => ({ ...v, poll: v.poll && host(v.poll, people) })
export const nameRace = (r: Race, people: People): Race => host(r, people)
