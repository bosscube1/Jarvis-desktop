import { app, clipboard, nativeImage } from 'electron'
import path from 'node:path'
import fs from 'node:fs'
import { BUILT_IN_THEMES } from '@shared/themes'
import { fuzzyMatch } from '@shared/fuzzy'
import { getSettings, updateSettings } from '@main/core/settingsStore'
import { broadcast } from '@main/core/ipc'
import { createLogger } from '@main/core/logger'
import { allApps, launchApp } from './appIndex'
import { windowService } from './windowService'
import { chatWindowService } from './chatWindowService'
import { captureScreenPng } from './screenCapture'
import { startTimer, cancelAllTimers, listTimers } from './timerService'
import * as ai from './aiService'

/**
 * Voice command router. Deterministic intents first (open apps, timers,
 * screenshots, overlay/theme control); anything unmatched becomes an AI
 * conversation turn whose reply is spoken back.
 *
 * route() returns the sentence to speak, or null when the AI path owns the
 * reply (the voice service hooks its completion separately).
 */

const log = createLogger('voice-router')

export interface RouteResult {
  /** immediate spoken confirmation; null → AI is generating the reply */
  spoken: string | null
  /** set when the transcript was handed to the AI */
  aiHandled?: boolean
}

/** Strip markdown for speech output. */
export function speechify(markdown: string, maxLen = 600): string {
  const text = markdown
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_#>|-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > maxLen ? `${text.slice(0, maxLen)}…` : text
}

function matchApp(name: string): { appId: string; title: string } | null {
  let best: { appId: string; title: string; score: number } | null = null
  for (const app of allApps()) {
    const match = fuzzyMatch(name, app.name)
    if (match && (!best || match.score > best.score)) {
      best = { appId: app.appId, title: app.name, score: match.score }
    }
  }
  return best && best.score > 4 ? best : null
}

async function takeScreenshot(): Promise<string> {
  const png = await captureScreenPng(4096)
  const dir = path.join(app.getPath('pictures'), 'JARVIS')
  fs.mkdirSync(dir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const file = path.join(dir, `screenshot-${stamp}.png`)
  fs.writeFileSync(file, png)
  clipboard.writeImage(nativeImage.createFromBuffer(png))
  return file
}

export async function route(
  transcript: string,
  onAiFinish: (outcome: { text: string; error?: string }) => void
): Promise<RouteResult> {
  const text = transcript.trim().toLowerCase().replace(/[.!?]+$/, '')
  if (!text) return { spoken: 'I did not catch that.' }
  log.info(`routing: "${text}"`)

  // open / launch an application
  const open = /^(?:open|launch|start|run) (?:the )?(.+)$/.exec(text)
  if (open && !/^(?:a |the )?timer/.test(open[1])) {
    const target = open[1].trim()
    if (/^(?:ai )?chat$/.test(target)) {
      chatWindowService.show()
      return { spoken: 'Chat open.' }
    }
    const match = matchApp(target)
    if (match) {
      launchApp(match.appId)
      return { spoken: `Opening ${match.title}.` }
    }
    return { spoken: `I could not find an app called ${target}.` }
  }

  // timers
  const timer = /(?:set |start )?(?:a |another )?timer (?:for )?(\d+)\s*(hour|minute|min|second|sec)s?/.exec(text)
  if (timer) {
    const amount = parseInt(timer[1], 10)
    const unit = timer[2]
    const ms = unit.startsWith('hour') ? amount * 3600_000 : unit.startsWith('min') ? amount * 60_000 : amount * 1000
    const label = `${amount} ${unit.startsWith('min') ? 'minute' : unit.startsWith('hour') ? 'hour' : 'second'}${amount === 1 ? '' : 's'}`
    startTimer(ms, label)
    return { spoken: `Timer set for ${label}.` }
  }
  if (/cancel (?:the |all )?timers?/.test(text)) {
    const count = cancelAllTimers()
    return { spoken: count > 0 ? `Cancelled ${count} timer${count === 1 ? '' : 's'}.` : 'No timers running.' }
  }
  if (/(?:how long|time left|list) (?:on |of )?(?:the |my )?timers?/.test(text)) {
    const active = listTimers()
    if (active.length === 0) return { spoken: 'No timers running.' }
    const parts = active.map((t) => `${Math.ceil((t.endsAt - Date.now()) / 60_000)} minutes left on the ${t.label} timer`)
    return { spoken: parts.join('. ') }
  }

  // screenshot
  if (/(?:take|grab) (?:a )?screenshot|screenshot this/.test(text)) {
    await takeScreenshot()
    return { spoken: 'Screenshot saved and copied.' }
  }

  // overlay control
  if (/(?:hide|close) (?:the )?(?:overlay|hud|widgets)/.test(text)) {
    if (windowService.getState().visible) windowService.toggleOverlay()
    return { spoken: 'Overlay hidden.' }
  }
  if (/(?:show|open) (?:the )?(?:overlay|hud|widgets)/.test(text)) {
    if (!windowService.getState().visible) windowService.toggleOverlay()
    return { spoken: 'Overlay up.' }
  }

  // theme switching
  const theme = /(?:switch |change |set )?theme (?:to )?(.+)$/.exec(text)
  if (theme) {
    const wanted = theme[1].trim()
    const found = BUILT_IN_THEMES.find(
      (t) => fuzzyMatch(wanted, t.name) !== null && wanted.length >= 3
    )
    if (found) {
      const next = updateSettings({ appearance: { themeId: found.id } })
      broadcast('settings:changed', next)
      return { spoken: `Theme set to ${found.name}.` }
    }
    return { spoken: `I do not have a theme called ${wanted}.` }
  }

  // screen summarization
  if (/summari[sz]e (?:my |the )?screen|what(?:'s| is) on (?:my |the )?screen/.test(text)) {
    chatWindowService.show()
    const ack = await ai.send(
      {
        conversationId: null,
        text: 'Summarize what is on my screen right now.',
        attach: 'screen'
      },
      { onFinish: onAiFinish }
    )
    chatWindowService.show(ack.conversationId)
    return { spoken: null, aiHandled: true }
  }

  // clipboard understanding
  if (/clipboard/.test(text)) {
    chatWindowService.show()
    const ack = await ai.send(
      {
        conversationId: null,
        text: 'Explain the contents of my clipboard concisely.',
        attach: 'clipboard'
      },
      { onFinish: onAiFinish }
    )
    chatWindowService.show(ack.conversationId)
    return { spoken: null, aiHandled: true }
  }

  // everything else → AI conversation (voice thread)
  chatWindowService.show()
  const ack = await ai.send(
    { conversationId: voiceConversationId, text: transcript.trim() },
    { onFinish: onAiFinish }
  )
  voiceConversationId = ack.conversationId
  chatWindowService.show(ack.conversationId)
  return { spoken: null, aiHandled: true }
}

/** one rolling voice conversation per app session */
let voiceConversationId: string | null = null

export function resetVoiceConversation(): void {
  voiceConversationId = null
}

/** exposed so the settings check in getSettings stays the single source */
export function speakRepliesEnabled(): boolean {
  return getSettings().voice.speakReplies
}
