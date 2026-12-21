import { forwardRef, type ReactNode } from 'react'
import { motion, useDragControls } from 'framer-motion'

// Bottom sheet on phones (swipe the handle down to dismiss), centered popup on
// wider screens. A native dialog, so focus trap and Esc come for free; children
// stay mounted while it is closed. Open with ref.current.showModal().
const Sheet = forwardRef<HTMLDialogElement, { label: string; children: ReactNode }>(({ label, children }, ref) => {
  const drag = useDragControls()
  return (
    <dialog ref={ref} aria-label={label} className="sheet" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
      <motion.div
        drag="y"
        dragListener={false}
        dragControls={drag}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.8 }}
        onDragEnd={(e, info) => {
          if (info.offset.y > 90 || info.velocity.y > 500) (e.target as Element).closest('dialog')?.close()
        }}
        className="sheet-body"
      >
        {/* only the handle drags, so the content can still scroll */}
        <div onPointerDown={(e) => drag.start(e)} className="flex shrink-0 cursor-grab touch-none justify-center py-3 sm:hidden">
          <span className="h-1.5 w-12 rounded-full bg-[color:var(--field-line)]" />
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-6 sm:p-5">{children}</div>
      </motion.div>
    </dialog>
  )
})
export default Sheet
