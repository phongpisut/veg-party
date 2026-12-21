import { Button } from './ui'
import { getLang, setLang } from '../i18n'

// Shows the language you would switch to, in that language.
export default function LangToggle({ className = '' }: { className?: string }) {
  const thai = getLang() === 'th'
  return (
    <Button
      type="button"
      tone="table"
      onClick={() => setLang(thai ? 'en' : 'th')}
      lang={thai ? 'en' : 'th'}
      aria-label={thai ? 'Switch to English' : 'เปลี่ยนเป็นภาษาไทย'}
      className={`btn-square !text-base !font-extrabold ${className}`}
    >
      {thai ? 'EN' : 'ไทย'}
    </Button>
  )
}
