import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Button, GameBox } from './ui'
import type { People } from '../people'
import type { VoteState, Me } from '../types'
import { t } from '../i18n'

export default function Voting({
  vote,
  me,
  people,
  onCreate,
  onVote,
  onClose,
  onToggleAnonymous,
}: {
  vote: VoteState
  me: Me
  people: People
  onCreate: (title: string, topics: string[]) => void
  onVote: (topic: string) => void
  onClose: () => void
  onToggleAnonymous: () => void
}) {
  const { poll, votes, closed, anonymous } = vote
  const isHost = poll && poll.hostId === me.id
  const joined = !!me.name

  const [creating, setCreating] = useState(false)
  const [title, setTitle] = useState('')
  const [topics, setTopics] = useState('')

  const groups: Record<string, string[]> = {}
  if (poll) for (const topic of poll.topics) groups[topic] = []
  for (const [pubkey, topic] of votes) if (groups[topic]) groups[topic].push(pubkey)
  const total = poll ? votes.size : 0
  const myVote = poll ? votes.get(me.id) : null
  const emojiOf = (pubkey: string) => people.get(pubkey)?.emoji || '🦆'

  function create() {
    const answers = topics.split(',').map((x) => x.trim()).filter(Boolean)
    if (title.trim() && answers.length >= 2) {
      onCreate(title.trim(), answers)
      setTitle('')
      setTopics('')
      setCreating(false)
    }
  }

  const maxVotes = poll ? Math.max(0, ...Object.values(groups).map((g) => g.length)) : 0
  const showCreate = !poll || creating

  const status = poll && <span className="chip">{closed ? t('Closed') : total === 1 ? t('1 vote') : t('{n} votes', { n: total })}</span>

  return (
    <GameBox lid="beet" icon="🗳️" title={t('Party Vote')} status={status}>
      {showCreate ? (
        <div className="space-y-3">
          <p>{t('Ask the room a question. Everyone picks one answer and can change it until you close the vote.')}</p>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label={t('Question')}
            placeholder={t('What should we play next?')}
            className="field w-full px-4"
          />
          <input
            value={topics}
            onChange={(e) => setTopics(e.target.value)}
            aria-label={t('Answers, separated by commas')}
            placeholder={t('Mario Kart, Cards, Trivia')}
            className="field w-full px-4"
          />
          <div className="flex flex-wrap gap-3">
            <Button onClick={create} disabled={!title.trim() || topics.split(',').map((x) => x.trim()).filter(Boolean).length < 2}>
              {t('Start the vote')}
            </Button>
            {!!poll && (
              <Button tone="plain" onClick={() => setCreating(false)}>
                {t('Cancel')}
              </Button>
            )}
          </div>
        </div>
      ) : (
        <>
          <h3 className="break-words text-2xl leading-tight">{poll!.title}</h3>
          <p className="mt-1 text-soft">
            {t('Asked by {name}', { name: poll!.hostName })}
            {anonymous && t(' · anonymous')}
          </p>

          <div className="mt-4 space-y-2.5">
            <AnimatePresence initial={false}>
              {poll!.topics.map((topic) => {
                const voters = groups[topic] || []
                const count = voters.length
                const pct = total ? Math.round((count / total) * 100) : 0
                const isMine = myVote === topic
                const isWinner = closed && count === maxVotes && maxVotes > 0
                return (
                  <motion.button
                    key={topic}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    disabled={closed || !joined}
                    onClick={() => onVote(topic)}
                    aria-pressed={isMine}
                    className={`block w-full rounded-2xl border-[3px] bg-inset p-3 text-left ${
                      isWinner ? 'border-[color:var(--corn-edge)]' : isMine ? 'border-[color:var(--focus)]' : 'border-transparent enabled:hover:border-line'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <span
                        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 text-base font-extrabold ${
                          isMine ? 'border-leaf bg-leaf text-white' : 'border-[color:var(--field-line)] bg-[color:var(--field)]'
                        }`}
                      >
                        {isMine && '✓'}
                      </span>
                      <span className="min-w-0 break-words text-lg font-bold">
                        {topic} {isWinner && '🏆'}
                      </span>
                      <span className="ml-auto shrink-0 text-lg font-extrabold tabular-nums">
                        {count}
                        {closed && <span className="font-medium text-soft"> · {pct}%</span>}
                      </span>
                    </span>

                    {!anonymous && voters.length > 0 && (
                      <span className="mt-2 flex flex-wrap gap-1.5 pl-10">
                        {voters.map((pubkey) => (
                          <motion.span
                            key={pubkey}
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            title={people.get(pubkey)?.name || 'participant'}
                            className="token h-8 w-8 text-lg"
                          >
                            {emojiOf(pubkey)}
                          </motion.span>
                        ))}
                      </span>
                    )}

                    {closed && (
                      <span className="mt-2.5 block h-3 overflow-hidden rounded-full bg-line">
                        <motion.span
                          className={`block h-full origin-left rounded-full ${isWinner ? 'bg-corn' : 'bg-[color:var(--field-line)]'}`}
                          style={{ width: `${pct}%` }}
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{ duration: 0.5 }}
                        />
                      </span>
                    )}
                  </motion.button>
                )
              })}
            </AnimatePresence>
          </div>

          {closed && (
            <Button onClick={() => setCreating(true)} className="mt-4 w-full">
              {t('Start a new vote')}
            </Button>
          )}

          {isHost && !closed && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <label className="flex min-h-11 cursor-pointer items-center gap-3 font-bold">
                <input type="checkbox" checked={anonymous} onChange={() => onToggleAnonymous()} className="h-6 w-6 accent-[color:var(--leaf)]" />
                {t('Hide who voted')}
              </label>
              <Button tone="beet" onClick={onClose} className="max-sm:w-full">
                {t('Close vote')}
              </Button>
            </div>
          )}
          {!isHost && !closed && <p className="mt-3 text-soft">{t('{name} will close the vote to show the result.', { name: poll!.hostName })}</p>}
        </>
      )}
    </GameBox>
  )
}
