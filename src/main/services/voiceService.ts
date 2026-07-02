import type { VoiceState } from '@shared/ipc'
import { broadcast } from '@main/core/ipc'
import { createLogger } from '@main/core/logger'
import { bridge } from './bridge'
import * as tts from './ttsService'
import { route, speechify, speakRepliesEnabled } from './voiceRouter'
import { setTimerDoneHandler } from './timerService'
import { notify } from './notificationService'

/**
 * Voice interaction orchestration:
 *   hotkey → listening (WinRT STT via bridge, auto-endpoints on silence)
 *   → processing (intent router) → speaking (TTS chain) → idle.
 *
 * State transitions broadcast voice:state for the status-strip indicator.
 * Playback completion comes back from the renderer (voice:playbackDone).
 */

const log = createLogger('voice')

let state: VoiceState['state'] = 'idle'
let playbackResolve: (() => void) | null = null

function setState(next: VoiceState['state'], detail?: string): void {
  state = next
  broadcast('voice:state', { state: next, ...(detail ? { detail } : {}) })
}

/** Speak and wait for renderer playback (or SAPI dispatch) to finish. */
async function speakAndWait(text: string): Promise<void> {
  setState('speaking', text.slice(0, 80))
  try {
    const sink = await tts.speak(text)
    if (sink === 'renderer') {
      await new Promise<void>((resolve) => {
        playbackResolve = resolve
        // safety net: never hang on a lost playbackDone
        setTimeout(resolve, 60_000).unref()
      })
      playbackResolve = null
    }
  } catch (err) {
    log.warn(`tts failed entirely: ${String(err)}`)
  }
}

export function notifyPlaybackDone(): void {
  playbackResolve?.()
}

export async function stopSpeaking(): Promise<void> {
  await tts.stop()
  playbackResolve?.()
  if (state === 'speaking') setState('idle')
}

export async function trigger(): Promise<void> {
  if (state !== 'idle') {
    // pressing the hotkey while speaking = interrupt
    if (state === 'speaking') await stopSpeaking()
    return
  }

  if (!bridge.isUp()) {
    setState('idle', 'bridge offline')
    log.warn('voice trigger with bridge down')
    return
  }

  try {
    setState('listening')
    const result = await bridge.request<{ text: string; status: string }>(
      'stt.recognizeOnce',
      undefined,
      30_000
    )
    if (result.status !== 'Success' || !result.text.trim()) {
      setState('idle', 'no speech detected')
      return
    }

    setState('processing', result.text)
    const outcome = await route(result.text, (aiOutcome) => {
      // AI reply completed — speak it if enabled
      void (async () => {
        if (aiOutcome.error) {
          await speakAndWait(`Sorry, that failed. ${aiOutcome.error}`)
        } else if (speakRepliesEnabled() && aiOutcome.text) {
          await speakAndWait(speechify(aiOutcome.text))
        }
        setState('idle')
      })()
    })

    if (outcome.spoken) {
      await speakAndWait(outcome.spoken)
      setState('idle')
    } else if (!outcome.aiHandled) {
      setState('idle')
    }
    // aiHandled: stay in 'processing' until the onFinish above runs
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    log.error(`voice interaction failed: ${message}`)
    setState('idle', message)
    await speakAndWait(message.includes('privacy') || message.includes('Online speech') ? message : 'Voice input failed.')
    setState('idle')
  }
}

export function initVoice(): void {
  setTimerDoneHandler((timer) => {
    notify({ kind: 'success', title: 'Timer done', body: timer.label, source: 'timer' })
    void (async () => {
      await speakAndWait(`Your ${timer.label} timer is done.`)
      if (state === 'speaking') setState('idle')
    })()
  })
  log.info('ready')
}
