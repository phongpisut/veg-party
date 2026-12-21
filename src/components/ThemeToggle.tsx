import { motion } from 'framer-motion'
import { Button } from './ui'
import { t } from '../i18n'

export default function ThemeToggle({ theme, onToggle }: { theme: string; onToggle: () => void }) {
  const dark = theme === 'dark'
  return (
    <Button tone="table" onClick={onToggle} aria-label={dark ? t('Switch to light mode') : t('Switch to dark mode')} className="btn-square">
      <motion.span key={theme} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} transition={{ duration: 0.25 }}>
        {dark ? '🌙' : '☀️'}
      </motion.span>
    </Button>
  )
}
