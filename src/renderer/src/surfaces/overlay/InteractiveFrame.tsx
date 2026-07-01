import { motion, AnimatePresence } from 'motion/react'
import type { OverlayState } from '@shared/ipc'
import CornerBrackets from '@renderer/components/CornerBrackets'

/**
 * Screen-edge frame shown while the overlay accepts mouse input, so it is
 * always obvious whether a click will hit the HUD or the desktop below.
 */

interface InteractiveFrameProps {
  overlayState: OverlayState
}

export default function InteractiveFrame({
  overlayState
}: InteractiveFrameProps): React.JSX.Element {
  return (
    <AnimatePresence>
      {overlayState.interactive && (
        <motion.div
          className="pointer-events-none absolute inset-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <div
            className="absolute inset-1 rounded-xl border"
            style={{ borderColor: 'var(--j-primary-dim)', boxShadow: `inset 0 0 32px rgb(0 0 0 / 0.12)` }}
          />
          <CornerBrackets size={30} thickness={2.5} inset={6} glow />
          {overlayState.pinned && (
            <div className="mono absolute bottom-5 left-1/2 -translate-x-1/2 text-[10px] tracking-[0.3em] text-[var(--j-warn)]">
              INTERACTIVE PINNED — ESC TO RELEASE
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
