import { desktopCapturer } from 'electron'
import { windowService } from './windowService'

/**
 * Capture the overlay's display as a PNG, scaled to a maximum width —
 * shared by vision-model attachments and OCR.
 */
export async function captureScreenPng(maxWidth = 1568): Promise<Buffer> {
  const display = windowService.getTargetDisplay()
  const scale = Math.min(1, maxWidth / display.size.width)
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: {
      width: Math.round(display.size.width * scale),
      height: Math.round(display.size.height * scale)
    }
  })
  const source = sources.find((s) => s.display_id === String(display.id)) ?? sources[0]
  if (!source) throw new Error('Could not capture the screen.')
  return source.thumbnail.toPNG()
}
