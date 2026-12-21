// Duck race engine. The host only broadcasts names and a seed; every client runs
// this same simulation, so all screens show the same race without streaming it.
// Only + - * / and integer maths here: Math.sin/pow can differ between browsers.

import type { Key } from './i18n'

// Every screen works the race out for itself, so all of them must run the same rules.
// Raise this whenever a change here could alter how a given seed plays out.
export const RACE_VERSION = 2
export const MAX_DUCKS = 12
export const TRACK = 100 // finish line, in track units
export const COUNTDOWN_MS = 3500
const STEP = 1 / 30
const CRUISE = 4.3 // units per second
const GOLDEN_CHANCE = 0.05 // of races with a golden duck, which almost always wins
const HOLE_CHANCE = 0.125 // of races where a duck is knocked out for good

export type EventKind =
  | 'trip' | 'shot' | 'ufo' | 'offtrack' | 'butterfly' | 'bread' | 'selfie' | 'nap'
  | 'wrongway' | 'police' | 'tornado' | 'banana' | 'rocket' | 'chili' | 'goose' | 'lightning'
  | 'golden' | 'hole'

interface EventSpec {
  /** bad luck finds leaders, good luck finds stragglers, wild can go either way, rare has its own odds */
  luck: 'bad' | 'good' | 'wild' | 'rare'
  secs: number
  /** speed multiplier at progress u (0..1) through the event */
  speed: (u: number) => number
  /** wild events also carry the duck this far, somewhere in [min, max] units */
  carry?: [number, number]
  says: Key // follows the duck's name
}

export const EVENTS: Record<EventKind, EventSpec> = {
  trip: { luck: 'bad', secs: 1.5, speed: (u) => (u < 0.2 ? 0.9 : 0), says: 'trips over its own feet!' },
  shot: { luck: 'bad', secs: 1.9, speed: () => 0, says: 'gets shot down! Feathers everywhere!' },
  offtrack: { luck: 'bad', secs: 2.2, speed: () => 0.3, says: 'runs clean off the track!' },
  butterfly: { luck: 'bad', secs: 1.9, speed: () => 0.15, says: 'is distracted by a butterfly…' },
  bread: { luck: 'bad', secs: 1.6, speed: () => 0, says: 'stops for a slice of bread' },
  selfie: { luck: 'bad', secs: 1.5, speed: () => 0, says: 'stops to take a selfie' },
  nap: { luck: 'bad', secs: 2, speed: () => 0, says: 'falls asleep mid-race' },
  wrongway: { luck: 'bad', secs: 1.4, speed: () => -0.55, says: 'is running the wrong way!' },
  police: { luck: 'bad', secs: 1.9, speed: () => 0, says: 'gets pulled over for speeding' },
  ufo: { luck: 'wild', secs: 2.6, speed: () => 0, carry: [2, 19], says: 'is kidnapped by a UFO!' },
  tornado: { luck: 'wild', secs: 2, speed: () => 0, carry: [-1, 16], says: 'is sucked into a tornado!' },
  banana: { luck: 'good', secs: 1.3, speed: () => 2, says: 'slips on a banana and just keeps sliding!' },
  rocket: { luck: 'good', secs: 1.5, speed: () => 2.2, says: 'has strapped on a rocket!' },
  chili: { luck: 'good', secs: 1.8, speed: () => 1.9, says: 'ate a chili. It’s on fire!' },
  goose: { luck: 'good', secs: 2, speed: () => 1.75, says: 'is being chased by an angry goose!' },
  lightning: { luck: 'good', secs: 2.4, speed: (u) => (u < 0.3 ? 0 : 2.4), says: 'is struck by lightning… and supercharged!' },
  // golden lasts until the finish line
  golden: { luck: 'rare', secs: 60, speed: () => 1.95, says: 'has become the GOLDEN DUCK!' },
  hole: { luck: 'rare', secs: 2.2, speed: () => 0, says: 'falls down a bottomless hole. It’s OUT!' },
}
const COMMON = (Object.keys(EVENTS) as EventKind[]).filter((k) => EVENTS[k].luck !== 'rare')

export interface RaceEvent {
  duck: number
  kind: EventKind
  start: number
  end: number
}
export interface Call {
  at: number
  duck: number
  text: Key // follows the duck's name
}
export interface RaceSim {
  /** track position of every duck at every step: pos[step * ducks + duck] */
  pos: Float64Array
  ducks: number
  steps: number
  events: RaceEvent[]
  calls: Call[]
  /** seconds each duck took; ducks still running at the end are Infinity */
  times: number[]
  /** when each duck was knocked out; Infinity if it wasn't */
  out: number[]
  /** duck indexes, winner first, knocked-out ducks last */
  order: number[]
  duration: number
}

export function rng(seed: string): () => number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffled<T>(list: readonly T[], rand: () => number): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
const smooth = (u: number) => u * u * (3 - 2 * u)

export function simulate(n: number, seed: string): RaceSim {
  const rand = rng(seed)
  const between = (lo: number, hi: number) => lo + rand() * (hi - lo)
  const all = Array.from({ length: n }, (_, i) => i)

  const x = all.map(() => 0)
  const times = all.map(() => Infinity)
  const out = all.map(() => Infinity)
  const pos: number[] = [...x]
  const events: RaceEvent[] = []
  const calls: Call[] = []

  // each duck's own rhythm: speed drifts between random levels every WAVE seconds
  const WAVE = 1.3
  const mood = all.map(() => Array.from({ length: 60 }, () => between(-0.38, 0.38)))
  const kick = all.map(() => between(0, 0.3)) // how much is left for the final sprint
  const active: (RaceEvent & { carry: number })[] = []
  const fired = all.map(() => -9) // when each duck's last event ended
  const grit = all.map(() => 0) // "adrenaline" runs out at this time

  let bag: EventKind[] = []
  let nextEvent = between(2, 2.8)
  const gap = clamp(4 / n + 3, 3.2, 4) // seconds between events, so each one gets its moment
  let sprinting = false
  let photoDrama = rand() < 0.3 // sometimes disaster strikes right before the line
  let leader = -1
  let lastCall = -9
  let winnerAt = Infinity
  // rare events wait for the leaders to reach a random point; with two ducks a knockout would end the race
  let goldenAt = rand() < GOLDEN_CHANCE ? between(35, 58) : Infinity
  let holeAt = n > 2 && rand() < HOLE_CHANCE ? between(25, 70) : Infinity
  let golden = -1
  let step = 0

  const say = (at: number, duck: number, text: Key) => {
    calls.push({ at, duck, text })
    lastCall = at
  }

  const racing = (i: number) => times[i] === Infinity && out[i] === Infinity
  // ducks something can happen to right now, leader first; nothing stops a golden duck
  const targets = (t: number) =>
    all
      .filter((i) => racing(i) && i !== golden && !active.some((e) => e.duck === i) && t - fired[i] > 1.2 && x[i] > 3 && x[i] < TRACK - 4)
      .sort((a, b) => x[b] - x[a] || a - b)

  const startRare = (t: number, kind: 'golden' | 'hole', from: number[]) => {
    if (!from.length) return false // everyone is busy, try again next step
    const duck = from[Math.floor(rand() * from.length)]
    const e = { duck, kind, start: t, end: t + EVENTS[kind].secs }
    active.push({ ...e, carry: 0 })
    events.push(e)
    say(t, duck, EVENTS[kind].says)
    lastCall = t + 1.2 // let it sink in before anything else is announced
    nextEvent = Math.max(nextEvent, t + 2)
    return true
  }

  const start = (t: number, front: number, forceLeader = false) => {
    const free = targets(t)
    if (!free.length) return
    // draw from a shuffled bag, so one race shows many different events
    if (!bag.length) bag = shuffled(COMMON, rand)
    let at = bag.findIndex((k) => !forceLeader || EVENTS[k].luck === 'bad')
    // no long trips when the line is close, or the race would be decided by them
    if (front > 78 && !forceLeader) at = bag.findIndex((k) => EVENTS[k].luck !== 'wild')
    if (at < 0) return
    const kind = bag.splice(at, 1)[0]
    const spec = EVENTS[kind]
    let duck: number
    if (forceLeader || kind === 'police') duck = free[0]
    else {
      // chance falls off with rank (bad luck) or towards the front (good luck)
      const w = free.map((_, r) => (spec.luck === 'bad' ? free.length - r : spec.luck === 'good' ? (r + 1) * (r + 1) : 1))
      let roll = rand() * w.reduce((a, b) => a + b, 0)
      duck = free[w.findIndex((v) => (roll -= v) < 0)] ?? free[0]
    }
    const e = { duck, kind, start: t, end: t + spec.secs, carry: spec.carry ? between(spec.carry[0], spec.carry[1]) : 0 }
    // nobody gets carried over the finish line
    e.carry = Math.min(e.carry, front + 5 - x[duck], TRACK - 8 - x[duck])
    active.push(e)
    events.push({ duck, kind, start: e.start, end: e.end })
    say(t, duck, spec.says)
  }

  while (step < 60 / STEP) {
    step++
    const t = step * STEP
    const running = all.filter(racing)
    const front = Math.max(...all.map((i) => (out[i] === Infinity ? x[i] : 0)))

    if (winnerAt === Infinity) {
      if (front > goldenAt) {
        const from = targets(t)
        if (startRare(t, 'golden', from.slice(Math.floor(from.length / 2)))) {
          goldenAt = Infinity
          golden = events[events.length - 1].duck
        }
      }
      if (front > holeAt && t > lastCall) {
        const from = targets(t)
        if (startRare(t, 'hole', from)) {
          holeAt = Infinity
          out[events[events.length - 1].duck] = t
        }
      }
      if (t >= nextEvent && front < 84) {
        start(t, front)
        nextEvent = t + gap * between(0.7, 1.3)
      }
      if (!sprinting && front > 76) {
        sprinting = true
        // a dark horse from the back half finds another gear
        const back = running.sort((a, b) => x[b] - x[a] || a - b).slice(Math.floor(running.length / 2))
        kick[back[Math.floor(rand() * back.length)]] += between(0.15, 0.6)
      }
      if (photoDrama && front > 87) {
        photoDrama = false
        start(t, front, true)
      }
    }

    // the pack: where the front half is right now
    const sorted = running.map((i) => x[i]).sort((a, b) => b - a)
    const pace = sorted[Math.floor((sorted.length - 1) / 3)] ?? TRACK

    for (const i of all) {
      if (out[i] !== Infinity) continue // stays where it fell
      if (times[i] !== Infinity) {
        x[i] = Math.min(x[i] + CRUISE * STEP * 0.8, TRACK + 9 - 1.2 * times.filter((v) => v < times[i]).length) // jog to a stop
        continue
      }
      const w = t / WAVE
      const k = Math.floor(w)
      let v = 1 + mood[i][k] + (mood[i][k + 1] - mood[i][k]) * smooth(w - k)
      // slipstream: the further behind the pack, the harder a duck pushes
      v += sprinting ? clamp((pace - x[i]) * 0.09, -0.2, 0.6) : clamp((pace - x[i]) * 0.06, -0.16, 0.55)
      if (t < grit[i]) v += 0.22
      if (sprinting) v += kick[i] * clamp((front - 76) / 8, 0, 1)
      if (t < 1) v *= t // off the line

      const e = active.find((a) => a.duck === i)
      let move = v
      if (e) {
        const u = (t - e.start) / (e.end - e.start)
        move = EVENTS[e.kind].speed(u) * (EVENTS[e.kind].luck === 'good' ? v : 1)
        if (e.carry && u > 0.3 && u <= 0.8) move += e.carry / ((e.end - e.start) * 0.5) / CRUISE
        if (t >= e.end) {
          active.splice(active.indexOf(e), 1)
          fired[i] = t
          if (EVENTS[e.kind].luck === 'bad') grit[i] = t + 3
        }
      }
      const before = x[i]
      x[i] = Math.max(0, before + move * CRUISE * STEP)
      if (x[i] >= TRACK) {
        // exact crossing time inside the step, so photo finishes are real
        times[i] = t - STEP + (STEP * (TRACK - before)) / (x[i] - before)
        winnerAt = Math.min(winnerAt, times[i])
        if (i === golden) events.find((v) => v.kind === 'golden')!.end = times[i]
      }
    }
    for (const i of all) pos.push(x[i])

    const now = all.filter((i) => out[i] === Infinity).sort((a, b) => x[b] - x[a] || a - b)[0]
    if (now !== leader && winnerAt === Infinity) {
      if (leader >= 0 && t > 2 && t - lastCall > 0.7) say(t, now, sprinting ? 'storms into the lead!' : 'takes the lead!')
      leader = now
    }
    if (!all.some(racing) || t > winnerAt + 4.5) break
  }

  const order = [...all].sort((a, b) => {
    if (times[a] !== times[b]) return times[a] - times[b]
    if ((out[a] === Infinity) !== (out[b] === Infinity)) return out[a] === Infinity ? -1 : 1
    return x[b] - x[a] || a - b
  })
  return { pos: Float64Array.from(pos), ducks: n, steps: step, events, calls, times, out, order, duration: step * STEP + 0.8 }
}

/** Where a duck is t seconds into the race. */
export function positionAt(sim: RaceSim, duck: number, t: number): number {
  const f = clamp(t / STEP, 0, sim.steps)
  const k = Math.min(Math.floor(f), sim.steps - 1)
  const a = sim.pos[k * sim.ducks + duck]
  return a + (sim.pos[(k + 1) * sim.ducks + duck] - a) * (f - k)
}
