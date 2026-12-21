import { useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import type { Key } from '../i18n'

// Shared pieces of the board-game look. Styles live in index.css.

/** A boxed game: coloured lid with its playing piece and title, contents below. */
export function GameBox({
  lid,
  icon,
  title,
  status,
  children,
}: {
  lid: 'plum' | 'pond' | 'pumpkin' | 'beet' | 'gold' | 'leaf'
  icon: ReactNode
  title: string
  status?: ReactNode
  children: ReactNode
}) {
  return (
    <section className={`box lid-${lid}`}>
      <header className="box-lid">
        <span className="token h-11 w-11 text-2xl max-[359px]:hidden" aria-hidden>
          {icon}
        </span>
        <h2 className="min-w-0 text-[1.4rem] leading-tight sm:text-[1.75rem]">{title}</h2>
        {status && <div className="ml-auto shrink-0">{status}</div>}
      </header>
      <div className="p-4 sm:p-6">{children}</div>
    </section>
  )
}

export function Button({
  tone = 'corn',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'corn' | 'leaf' | 'beet' | 'plain' | 'table' }) {
  return <button {...props} className={`btn btn-${tone} ${className}`} />
}

// faces to play as
// Kept to emoji from 2020 or earlier, so older phones don't show an empty box
export const PIECES: { icon: string; label: Key; emojis: string[] }[] = [
  { icon: '🐻', label: 'Animals', emojis: ['🦆', '🐸', '🐢', '🦊', '🐻', '🐧', '🦋', '🐳', '🦄', '🐯', '🐙', '🐝', '🐬', '🦜', '🐹', '🐺'] },
  { icon: '🤖', label: 'Characters', emojis: ['👻', '🤖', '👽', '🤡', '🧙', '🧛', '🧟', '🥷', '🦸', '👸', '🤴', '🧜', '🧚', '🎅', '🧑‍🚀', '🧑‍🍳'] },
  { icon: '🌸', label: 'Flowers', emojis: ['🌸', '🌹', '🌻', '🌺', '🌷', '🌼', '💐', '🥀', '🏵️', '🍀', '🌵', '🌿', '🍁', '🍃', '🌴', '🌾'] },
  { icon: '🥕', label: 'Vegetables', emojis: ['🥕', '🥦', '🌽', '🍆', '🥑', '🍅', '🥬', '🥒', '🌶️', '🧄', '🧅', '🥔', '🍠', '🎃', '🍄', '🥜'] },
]
export const EMOJIS = PIECES.flatMap((g) => g.emojis)

/** One-off confetti, centred in the nearest positioned parent. */
export function Burst() {
  const bits = useRef(
    [...Array(28)].map((_, i) => ({
      i,
      a: (i / 28) * Math.PI * 2,
      d: 120 + Math.random() * 140,
      e: ['🎉', '✨', '🥳', '⭐', '🎊'][i % 5],
    })),
  ).current
  return (
    <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center">
      {bits.map((b) => (
        <motion.span
          key={b.i}
          className="absolute text-2xl"
          initial={{ x: 0, y: 0, opacity: 1, scale: 0.4 }}
          animate={{ x: Math.cos(b.a) * b.d, y: Math.sin(b.a) * b.d + 60, opacity: 0, scale: 1.3, rotate: 360 }}
          transition={{ duration: 1.4, ease: 'easeOut' }}
        >
          {b.e}
        </motion.span>
      ))}
    </div>
  )
}
