import { useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import CornerBrackets from '@renderer/components/CornerBrackets'
import { useSettings } from '@renderer/state/settings'

/**
 * Boot sequence — a short, tasteful power-on animation shown once per app
 * session: corner brackets draw in, the wordmark resolves, three status
 * lines confirm, then the whole thing dissolves into the idle HUD.
 */

const STATUS_LINES = ['CORE ONLINE', 'RENDER PIPELINE OK', 'ALL SYSTEMS NOMINAL'] as const

interface BootSequenceProps {
  onDone: () => void
}

export default function BootSequence({ onDone }: BootSequenceProps): React.JSX.Element {
  const { animationSpeed, reducedMotion } = useSettings((s) => s.settings.appearance)
  const speed = reducedMotion ? 0 : 1 / animationSpeed
  const [lineCount, setLineCount] = useState(0)
  const [leaving, setLeaving] = useState(false)

  // Millisecond timeline, scaled by the animation-speed setting.
  const timeline = useMemo(
    () => ({
      lineEvery: 260 * speed,
      linesStart: 650 * speed,
      exitAt: 2000 * speed,
      doneAt: 2400 * speed
    }),
    [speed]
  )

  useEffect(() => {
    if (speed === 0) {
      onDone()
      return
    }
    const timers: ReturnType<typeof setTimeout>[] = []
    STATUS_LINES.forEach((_, i) => {
      timers.push(setTimeout(() => setLineCount(i + 1), timeline.linesStart + i * timeline.lineEvery))
    })
    timers.push(setTimeout(() => setLeaving(true), timeline.exitAt))
    timers.push(setTimeout(onDone, timeline.doneAt))
    return () => timers.forEach(clearTimeout)
  }, [speed, timeline, onDone])

  return (
    <AnimatePresence>
      {!leaving && (
        <motion.div
          className="absolute inset-0 flex items-center justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.4 * speed } }}
        >
          <div className="relative flex flex-col items-center px-16 py-12">
            <motion.div
              initial={{ opacity: 0, scale: 1.15 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.45 * speed, ease: 'easeOut' }}
              className="absolute inset-0"
            >
              <CornerBrackets size={26} thickness={2} glow />
            </motion.div>

            {/* rotating reticle ring */}
            <motion.svg
              width="72"
              height="72"
              viewBox="0 0 72 72"
              className="mb-6"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.15 * speed, duration: 0.3 * speed }}
            >
              <motion.circle
                cx="36"
                cy="36"
                r="28"
                fill="none"
                stroke="var(--j-primary)"
                strokeWidth="2"
                strokeDasharray="132 44"
                strokeLinecap="round"
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 2.4 * Math.max(speed, 0.25), ease: 'linear' }}
                style={{ originX: '36px', originY: '36px', filter: 'drop-shadow(0 0 8px var(--j-glow))' }}
              />
              <circle cx="36" cy="36" r="9" fill="var(--j-primary)" opacity="0.9" />
            </motion.svg>

            <motion.h1
              className="mono text-3xl font-light tracking-[0.6em] text-[var(--j-primary)]"
              style={{ textShadow: '0 0 18px var(--j-glow)', marginRight: '-0.6em' }}
              initial={{ opacity: 0, letterSpacing: '1.2em' }}
              animate={{ opacity: 1, letterSpacing: '0.6em' }}
              transition={{ delay: 0.25 * speed, duration: 0.6 * speed, ease: 'easeOut' }}
            >
              JARVIS
            </motion.h1>

            <div className="mono mt-6 flex h-16 flex-col items-center gap-1 text-[11px] tracking-[0.25em]">
              {STATUS_LINES.slice(0, lineCount).map((line) => (
                <motion.span
                  key={line}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 * speed }}
                  className="text-[var(--j-text-dim)]"
                >
                  <span className="text-[var(--j-good)]">▸</span> {line}
                </motion.span>
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
