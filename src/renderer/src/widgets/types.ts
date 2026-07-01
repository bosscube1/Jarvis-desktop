import type { WidgetInstance } from '@shared/widgets'

/** Contract every widget component implements. */
export interface WidgetProps {
  instance: WidgetInstance
  /** overlay currently accepts mouse input (chrome + inputs usable) */
  interactive: boolean
  /** merge a patch into this instance's persisted config */
  updateConfig: (patch: Record<string, unknown>) => void
}
