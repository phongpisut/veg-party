import { useId } from 'react'
import { rng, shuffled } from '../duckRace'

const INK = '#1b1a22'
// [body, wing]: first ducks in a race always get different colours
const BODIES = [
  ['#ffd23f', '#f2a900'], ['#ffffff', '#d5dbe3'], ['#ff8fab', '#e85d84'], ['#6ec6ff', '#2f8fd6'],
  ['#7ddc7a', '#3aa655'], ['#b79cff', '#8259e0'], ['#ff8a4c', '#dd5a17'], ['#ef5350', '#b71c1c'],
  ['#3fd0c0', '#12988a'], ['#a9785a', '#74482d'], ['#8fa3b5', '#5d7285'], ['#4a4658', '#2d2a38'],
] as const
const HATS = ['none', 'cap', 'topHat', 'party', 'beanie', 'viking', 'propeller', 'cowboy', 'headband', 'flower', 'mohawk', 'bow', 'chef'] as const
const BEAKS = ['#ff9f1c', '#ff7a1a', '#ffc22e', '#e8622c']
const TRIMS = ['#d7263d', '#1b6ec2', '#1c7a45', '#7a4bb5', '#ff5fa2', '#0f7f7a', '#f0a202']

export interface Look {
  body: string
  wing: string
  head: string
  beak: string
  trim: string
  hat: (typeof HATS)[number] | 'crown'
  eyes: 'plain' | 'shades' | 'round' | 'patch'
  neckwear: 'none' | 'scarf' | 'bowtie'
  pattern: 'none' | 'belly' | 'spots' | 'stripes'
  round: number // body height, slim to chubby
  neck: number
  legs: number
}

/** Random looks for a whole race; same on every screen for the same race. */
export function duckLooks(n: number, raceId: string): Look[] {
  const rand = rng(`look:${raceId}`)
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)]
  const bodies = shuffled(BODIES, rand)
  const hats = shuffled(HATS, rand)
  return Array.from({ length: n }, (_, i) => {
    const [body, wing] = bodies[i % bodies.length]
    return {
      body,
      wing,
      head: rand() < 0.25 ? pick(BODIES)[1] : body,
      beak: pick(BEAKS),
      trim: pick(TRIMS),
      hat: hats[i % hats.length],
      eyes: pick(['plain', 'plain', 'plain', 'shades', 'round', 'patch'] as const),
      neckwear: pick(['none', 'none', 'scarf', 'bowtie'] as const),
      pattern: pick(['none', 'belly', 'spots', 'stripes'] as const),
      round: 18 + rand() * 10,
      neck: rand() * 15,
      legs: rand() * 9,
    }
  })
}

export const GOOSE: Look = {
  body: '#ffffff', wing: '#e3e7ec', head: '#ffffff', beak: '#ff7a1a', trim: '#d7263d', hat: 'none',
  eyes: 'plain', neckwear: 'none', pattern: 'none', round: 23, neck: 20, legs: 4,
}

function Hat({ kind, trim }: { kind: Look['hat']; trim: string }) {
  const s = { stroke: INK, strokeWidth: 2.5, strokeLinejoin: 'round' as const }
  switch (kind) {
    case 'cap':
      return <path d="M-15-6A15 14 0 0 1 13-9L27-7Q28-3 24-3L-15-3Z" fill={trim} {...s} />
    case 'topHat':
      return (
        <>
          <path d="M-12-13L-14-37H10L9-13Z" fill="#33303f" {...s} />
          <path d="M-12.500-19H9.500" stroke={trim} strokeWidth="5" />
          <rect x="-20" y="-15" width="37" height="5" rx="2.500" fill="#33303f" {...s} />
        </>
      )
    case 'party':
      return (
        <>
          <path d="M-12-10L10-13L-4-38Z" fill={trim} {...s} />
          <path d="M-8-18L6-20M-6-27L1-28" stroke="#fff" strokeWidth="3" />
          <circle cx="-4" cy="-38" r="4.500" fill="#ffc42e" {...s} />
        </>
      )
    case 'beanie':
      return (
        <>
          <path d="M-15-7A15 17 0 0 1 14-9Z" fill={trim} {...s} />
          <rect x="-18" y="-10" width="35" height="7" rx="3.500" fill="#fff" {...s} />
          <circle cx="-1" cy="-25" r="5" fill="#fff" {...s} />
        </>
      )
    case 'viking':
      return (
        <>
          <path d="M-13-12Q-25-14-23-30Q-15-24-7-20ZM11-14Q23-17 20-32Q12-25 5-21Z" fill="#fff4d6" {...s} />
          <path d="M-16-6A16 16 0 0 1 15-8Z" fill="#9aa7b5" {...s} />
          <path d="M-17-6H16" stroke={INK} strokeWidth="5" strokeLinecap="round" />
        </>
      )
    case 'propeller':
      return (
        <>
          <path d="M-15-6A15 15 0 0 1 14-8Z" fill={trim} {...s} />
          <path d="M-1-20V-28" stroke={INK} strokeWidth="3" />
          <g className="duck-propeller">
            <ellipse cx="-1" cy="-29" rx="14" ry="3.500" fill="#ffc42e" {...s} />
          </g>
        </>
      )
    case 'cowboy':
      return (
        <>
          <path d="M-12-11Q-13-30-6-29Q-1-25 4-29Q11-31 11-12Z" fill="#a4673a" {...s} />
          <path d="M-25-16Q-22-7 0-8Q21-8 24-18Q16-12 0-12Q-16-11-25-16Z" fill="#a4673a" {...s} />
        </>
      )
    case 'headband':
      return (
        <>
          <path d="M-15-6L-27-13L-25-4L-29 3L-15-2Z" fill={trim} {...s} />
          <path d="M-15-5Q0-11 15-8" stroke={INK} strokeWidth="9" strokeLinecap="round" fill="none" />
          <path d="M-15-5Q0-11 15-8" stroke={trim} strokeWidth="5" strokeLinecap="round" fill="none" />
        </>
      )
    case 'flower':
      return (
        <g transform="translate(-6 -16)">
          {[[0, -7], [7, -2], [4, 6], [-4, 6], [-7, -2]].map(([x, y]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r="5" fill={trim} {...s} strokeWidth="2" />
          ))}
          <circle r="4" fill="#ffc42e" {...s} strokeWidth="2" />
        </g>
      )
    case 'mohawk':
      return <path d="M-17-1L-24-12L-15-13L-17-25L-7-20L-3-33L4-20L13-27L12-10Q-2-16-17-1Z" fill={trim} {...s} />
    case 'bow':
      return (
        <>
          <path d="M-4-17L-19-27V-9ZM-4-17L11-28V-10Z" fill={trim} {...s} />
          <circle cx="-4" cy="-17" r="4" fill={trim} {...s} />
        </>
      )
    case 'chef':
      return (
        <>
          <path d="M-12-12Q-25-20-15-29Q-10-39 0-33Q11-39 14-28Q22-19 11-13Z" fill="#fff" {...s} />
          <rect x="-13" y="-15" width="25" height="7" rx="2" fill="#fff" {...s} />
        </>
      )
    case 'crown':
      return <path d="M-15-9L-18-31L-8-21L-1-35L6-21L17-32L14-10Z" fill="#ffc42e" {...s} />
    default:
      return null
  }
}

/** A running duck, facing right. Legs and moods are driven by CSS in race.css. */
export default function Duck({ look, crown = false, className = '' }: { look: Look; crown?: boolean; className?: string }) {
  const clip = useId()
  const { body, wing, head, round } = look
  const hipY = 96 - look.legs // longer legs lift the whole duck
  const s = { stroke: INK, strokeWidth: 3, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }
  const bodyY = hipY - 18
  const headY = bodyY - 29 - look.neck

  const leg = (x: number, far: boolean) => (
    <g className={`duck-leg ${far ? 'duck-leg-far' : ''}`} style={{ transformOrigin: `${x}px ${hipY}px` }}>
      <path d={`M${x} ${hipY - 4}V122`} stroke={INK} strokeWidth="8" strokeLinecap="round" />
      <path d={`M${x - 4} 125L${x + 2} 115L${x + 17} 124Q${x + 18} 127 ${x + 14} 127H${x - 2}Z`} fill={look.beak} {...s} />
      <path d={`M${x} ${hipY - 4}V121`} stroke={look.beak} strokeWidth="3.500" strokeLinecap="round" />
    </g>
  )

  return (
    <svg viewBox="0 0 126 130" className={`duck ${className}`} aria-hidden>
      {leg(48, true)}
      {leg(60, false)}
      <g className="duck-body">
        {/* tail, neck outline, body, then the neck again in colour to hide the seam */}
        <path d={`M26 ${bodyY - 6}Q8 ${bodyY - 10} 5 ${bodyY - 27}Q18 ${bodyY - 19} 36 ${bodyY - 15}Z`} fill={wing} {...s} className="tint-dark" />
        <path d={`M70 ${bodyY - 4}Q82 ${bodyY - 14} 83 ${headY}`} stroke={INK} strokeWidth="23" strokeLinecap="round" fill="none" />
        <ellipse className="tint" cx="51" cy={bodyY} rx="35" ry={round} fill={body} {...s} />
        <clipPath id={clip}>
          <ellipse cx="51" cy={bodyY} rx="33.500" ry={round - 1.5} />
        </clipPath>
        <g clipPath={`url(#${clip})`} className="duck-pattern">
          {look.pattern === 'belly' && <ellipse cx="58" cy={bodyY + 15} rx="32" ry="13" fill="#fff" opacity=".75" />}
          {look.pattern === 'spots' && [[28, -8], [40, 13], [52, -14], [70, 12], [22, 8]].map(([x, y]) => <circle key={x} cx={x} cy={bodyY + y} r="5" fill={wing} />)}
          {look.pattern === 'stripes' && [22, 36, 50, 64].map((x) => <path key={x} d={`M${x} ${bodyY - 30}l-5 60`} stroke={wing} strokeWidth="6" />)}
        </g>
        <path d={`M69 ${bodyY - 3}Q82 ${bodyY - 14} 83 ${headY}`} stroke={body} strokeWidth="17" strokeLinecap="round" fill="none" className="tint-line" />
        <g className="duck-wing" style={{ transformOrigin: `32px ${bodyY - 4}px` }}>
          <path d={`M27 ${bodyY - 5}Q46 ${bodyY - 16} 62 ${bodyY - 2}Q58 ${bodyY + 13} 40 ${bodyY + 11}Q30 ${bodyY + 8} 27 ${bodyY - 5}Z`} fill={wing} {...s} className="tint-dark" />
        </g>
        {look.neckwear === 'scarf' && (
          <>
            <path d={`M70 ${bodyY - 16}l-20 -8l3 11l-8 5l22 3Z`} fill={look.trim} {...s} strokeWidth="2.500" />
            <path d={`M69 ${bodyY - 15}Q80 ${bodyY - 6} 91 ${bodyY - 14}`} stroke={INK} strokeWidth="11" strokeLinecap="round" fill="none" />
            <path d={`M69 ${bodyY - 15}Q80 ${bodyY - 6} 91 ${bodyY - 14}`} stroke={look.trim} strokeWidth="6" strokeLinecap="round" fill="none" />
          </>
        )}
        {look.neckwear === 'bowtie' && (
          <path d={`M87 ${bodyY - 10}l-10 -7v14ZM87 ${bodyY - 10}l10 -7v14Z`} fill={look.trim} {...s} strokeWidth="2.500" />
        )}
        <g transform={`translate(84 ${headY})`}>
          <path d="M11-3Q24-8 36-1Q40 2 35 5Q22 10 10 8Z" fill={look.beak} {...s} />
          <path d="M16 3Q26 5 36 2" stroke={INK} strokeWidth="2" fill="none" />
          <circle className="tint" r="17" fill={head} {...s} />
          <g className="eye eye-normal">
            <circle cx="6" cy="-4" r="5.500" fill="#fff" stroke={INK} strokeWidth="2" />
            <circle cx="8" cy="-4" r="2.800" fill={INK} />
          </g>
          <g className="eye eye-wide">
            <circle cx="5" cy="-5" r="8.500" fill="#fff" stroke={INK} strokeWidth="2" />
            <circle cx="7" cy="-5" r="2.600" fill={INK} />
          </g>
          <path className="eye eye-dizzy" d="M0-9L11 2M11-9L0 2" stroke={INK} strokeWidth="3.500" strokeLinecap="round" />
          <path className="eye eye-sleep" d="M0-4Q6 2 12-4" stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none" />
          <path className="eye eye-happy" d="M0-2Q6-9 12-2" stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none" />
          {look.eyes === 'shades' && <path className="duck-specs" d="M-16-7L-2-8H15L13 1Q6 4 0 0L-2-5Z" fill={INK} stroke={INK} strokeWidth="2" strokeLinejoin="round" />}
          {look.eyes === 'round' && <path className="duck-specs" d="M-16-6L-3-5M6-13A8.500 8.500 0 1 0 6 4A8.500 8.500 0 1 0 6-13" stroke={look.trim} strokeWidth="3" fill="none" />}
          {look.eyes === 'patch' && <path className="duck-specs" d="M-16-10L0-9L15-13M0-10H13L11 1Q6 4 1 0Z" fill={INK} stroke={INK} strokeWidth="2.500" strokeLinejoin="round" />}
          <Hat kind={crown ? 'crown' : look.hat} trim={look.trim} />
        </g>
      </g>
    </svg>
  )
}
