import { useRef, useState } from 'react'
import wasmUrl from 'fast_qr/fast_qr_bg.wasm?url'
import { Button } from './ui'
import { ROOM, inviteLink } from '../nostr'
import { t } from '../i18n'

const QUIET = 4 // blank modules around the code; scanners need this margin

// Encoder is Rust compiled to WASM, fetched only when someone opens the QR.
async function qrPath(text: string): Promise<{ d: string; size: number }> {
  const { default: init, qr } = await import('fast_qr')
  await init({ module_or_path: wasmUrl })
  const cells = qr(text) // row-major n*n grid, 1 = dark
  const n = Math.sqrt(cells.length)
  if (!n) throw new Error('QR encoding failed')
  let d = ''
  cells.forEach((dark, i) => {
    if (dark) d += `M${(i % n) + QUIET} ${Math.floor(i / n) + QUIET}h1v1h-1z`
  })
  return { d, size: n + QUIET * 2 }
}

export default function InviteQr() {
  const dialog = useRef<HTMLDialogElement>(null)
  const [code, setCode] = useState<{ d: string; size: number } | null>(null)
  const [failed, setFailed] = useState(false)

  async function open() {
    dialog.current?.showModal()
    if (code) return
    setFailed(false)
    try {
      setCode(await qrPath(inviteLink()))
    } catch (err) {
      console.warn('qr failed', err)
      setFailed(true)
    }
  }

  return (
    <>
      <Button tone="plain" onClick={open} className="!px-2">
        {t('📱 Show QR')}
      </Button>

      {/* native dialog: top layer, focus trap and Esc come for free */}
      <dialog
        ref={dialog}
        aria-label={t('Invite QR code')}
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        className="box qr-dialog !fixed m-auto w-[min(90vw,23rem)] p-0 text-ink"
      >
        <div className="p-5 text-center">
          <h2 className="text-3xl">{t('Scan to join')}</h2>
          {/* always dark on white, even in dark mode, so every camera can read it */}
          <div className="mx-auto mt-4 grid aspect-square w-full place-items-center overflow-hidden rounded-2xl border-[6px] border-corn bg-white text-night">
            {code ? (
              <svg viewBox={`0 0 ${code.size} ${code.size}`} shapeRendering="crispEdges" role="img" aria-label={t('QR code for room {room}', { room: ROOM })} className="h-full w-full">
                <path d={code.d} fill="#000" />
              </svg>
            ) : (
              <p className="p-4">{failed ? t('Could not draw the QR. Use “Copy link” instead.') : t('Drawing…')}</p>
            )}
          </div>
          <p className="mt-4 text-2xl font-extrabold tabular-nums">{ROOM}</p>
          <p className="mt-1 break-all text-sm text-soft">{inviteLink()}</p>
          <Button tone="plain" onClick={() => dialog.current?.close()} className="mt-4 w-full">
            {t('Close')}
          </Button>
        </div>
      </dialog>
    </>
  )
}
