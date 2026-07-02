import { randomUUID } from 'node:crypto'
import { WIDGET_META, WIDGET_TYPES, type WidgetInstance, type WidgetType } from '@shared/widgets'
import { kvGet, kvSet } from '@main/core/db'
import { broadcast } from '@main/core/ipc'
import { createLogger } from '@main/core/logger'
import { registerCommand } from './commandRegistry'
import { windowService } from './windowService'

/**
 * Widget layout persistence + palette integration.
 *
 * The renderer canvas owns interactive edits (drag/resize/config) and saves
 * the full layout; the main process owns add/remove via palette commands and
 * seeds a sensible default layout on first run.
 */

const log = createLogger('widgets')
const KV_KEY = 'widget-layout'

function isValidInstance(w: unknown): w is WidgetInstance {
  if (typeof w !== 'object' || w === null) return false
  const inst = w as Record<string, unknown>
  return (
    typeof inst.id === 'string' &&
    typeof inst.type === 'string' &&
    (WIDGET_TYPES as readonly string[]).includes(inst.type) &&
    typeof inst.x === 'number' &&
    typeof inst.y === 'number' &&
    typeof inst.w === 'number' &&
    typeof inst.h === 'number' &&
    typeof inst.config === 'object' &&
    inst.config !== null
  )
}

function defaultLayout(): WidgetInstance[] {
  const area = windowService.getTargetDisplay().workArea
  const margin = 24
  const right = (w: number): number => area.width - w - margin
  const clock = WIDGET_META.clock.defaultSize
  const weather = WIDGET_META.weather.defaultSize
  const system = WIDGET_META.system.defaultSize
  return [
    {
      id: randomUUID(),
      type: 'clock',
      x: right(clock.w),
      y: 64,
      ...clock,
      config: {}
    },
    {
      id: randomUUID(),
      type: 'weather',
      x: right(weather.w),
      y: 64 + clock.h + 16,
      ...weather,
      config: {}
    },
    {
      id: randomUUID(),
      type: 'system',
      x: right(system.w),
      y: 64 + clock.h + weather.h + 32,
      ...system,
      config: {}
    }
  ]
}

export function listWidgets(): WidgetInstance[] {
  const stored = kvGet<unknown>(KV_KEY)
  if (Array.isArray(stored)) {
    const valid = stored.filter(isValidInstance)
    if (valid.length !== stored.length) {
      log.warn(`dropped ${stored.length - valid.length} invalid widget instances`)
    }
    return valid
  }
  const seeded = defaultLayout()
  kvSet(KV_KEY, seeded)
  log.info('seeded default layout')
  return seeded
}

export function saveWidgets(instances: WidgetInstance[]): void {
  kvSet(KV_KEY, instances.filter(isValidInstance))
}

function addWidget(type: WidgetType): void {
  const layout = listWidgets()
  const meta = WIDGET_META[type]
  const area = windowService.getTargetDisplay().workArea
  // cascade new widgets from the centre so several adds don't stack exactly
  const offset = (layout.length % 5) * 28
  const instance: WidgetInstance = {
    id: randomUUID(),
    type,
    x: Math.round((area.width - meta.defaultSize.w) / 2) + offset,
    y: Math.round(area.height * 0.28) + offset,
    ...meta.defaultSize,
    config: {}
  }
  const next = [...layout, instance]
  saveWidgets(next)
  broadcast('widgets:changed', next)
  log.info(`added ${type}`)
}

/** Add a widget by type name string; ignores unknown types (debug flag path). */
export function addWidgetByType(type: string): void {
  if ((WIDGET_TYPES as readonly string[]).includes(type)) {
    addWidget(type as WidgetType)
  } else {
    log.warn(`--add-widget: unknown type "${type}"`)
  }
}

export function registerWidgetCommands(): void {
  for (const type of WIDGET_TYPES) {
    registerCommand({
      id: `widget.add.${type}`,
      title: `Add Widget: ${WIDGET_META[type].title}`,
      subtitle: 'Place a new widget on the overlay',
      keywords: 'widget add new hud panel',
      run: () => addWidget(type)
    })
  }
}
