import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts'
import { getSettings } from '@main/core/settingsStore'
import { broadcast } from '@main/core/ipc'
import { createLogger } from '@main/core/logger'
import { bridge } from './bridge'

/**
 * Text-to-speech chain:
 *   1. Edge neural voices (msedge-tts — free, keyless, online). Audio is
 *      synthesized in main and played by the overlay renderer.
 *   2. SAPI via the bridge (offline, always works).
 *
 * speak() resolves once audio is *dispatched*; the renderer reports playback
 * completion through voice:playbackDone (handled by voiceService).
 */

const log = createLogger('tts')

let edgeBroken = false

async function synthesizeEdge(text: string, voice: string): Promise<Buffer> {
  const tts = new MsEdgeTTS()
  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3)
  const { audioStream } = tts.toStream(text)
  const chunks: Buffer[] = []
  return new Promise<Buffer>((resolve, reject) => {
    audioStream.on('data', (chunk: Buffer) => chunks.push(chunk))
    audioStream.on('end', () => {
      const buffer = Buffer.concat(chunks)
      if (buffer.length === 0) reject(new Error('edge-tts returned no audio'))
      else resolve(buffer)
    })
    audioStream.on('error', reject)
  })
}

/**
 * Speak text. Returns 'renderer' when the overlay plays the audio (caller
 * waits for voice:playbackDone) or 'sapi' when the bridge speaks directly.
 */
export async function speak(text: string): Promise<'renderer' | 'sapi'> {
  const clean = text.trim()
  if (!clean) return 'sapi'
  const { ttsVoice, sapiRate } = getSettings().voice

  if (!edgeBroken) {
    try {
      const mp3 = await synthesizeEdge(clean, ttsVoice)
      broadcast('voice:audio', { mp3Base64: mp3.toString('base64') })
      return 'renderer'
    } catch (err) {
      log.warn(`edge tts failed (${String(err)}) — falling back to SAPI`)
      edgeBroken = true
      // re-probe edge after 10 minutes; outages/tightened tokens may be temporary
      setTimeout(() => {
        edgeBroken = false
      }, 600_000).unref()
    }
  }

  await bridge.request('tts.speak', { text: clean, rate: sapiRate })
  return 'sapi'
}

export async function stop(): Promise<void> {
  broadcast('voice:audio', null)
  if (bridge.isUp()) {
    await bridge.request('tts.stop').catch(() => {})
  }
}
