import { useEffect, useRef } from 'react'
import { jarvis } from '@renderer/lib/jarvis'

/**
 * Invisible audio sink for TTS: plays mp3 buffers broadcast by the main
 * process (voice:audio) and reports completion back so the voice state
 * machine can return to idle. A null payload stops playback immediately.
 */

export default function VoicePlayer(): null {
  const audioRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    return jarvis.on('voice:audio', (payload) => {
      // stop whatever is playing
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current.src = ''
        audioRef.current = null
      }
      if (!payload) return

      const audio = new Audio(`data:audio/mpeg;base64,${payload.mp3Base64}`)
      audioRef.current = audio
      const done = (): void => {
        if (audioRef.current === audio) audioRef.current = null
        void jarvis.invoke('voice:playbackDone')
      }
      audio.addEventListener('ended', done, { once: true })
      audio.addEventListener('error', done, { once: true })
      void audio.play().catch(done)
    })
  }, [])

  return null
}
