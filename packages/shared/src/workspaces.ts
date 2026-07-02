import type { WidgetInstance } from './widgets'

/**
 * Workspaces — named snapshots of theme + widget layout + pinned apps + open
 * window positions, restorable in one action from the palette.
 */

export interface WorkspaceWindowLayout {
  /** executable name (e.g. "chrome.exe") used to match windows on restore */
  processName: string
  /** first 24 chars of the window title at capture time, for fuzzy matching */
  titleHint: string
  x: number
  y: number
  w: number
  h: number
}

export interface Workspace {
  id: string
  name: string
  themeId: string
  widgetLayout: WidgetInstance[]
  /** AUMIDs of apps to launch when the workspace is applied */
  pinnedApps: string[]
  windowLayout: WorkspaceWindowLayout[]
  updatedAt: number
}
