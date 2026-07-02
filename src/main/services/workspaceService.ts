import { randomUUID } from 'node:crypto'
import type { Workspace, WorkspaceWindowLayout } from '@shared/workspaces'
import { kvGet, kvSet } from '@main/core/db'
import { broadcast } from '@main/core/ipc'
import { createLogger } from '@main/core/logger'
import { getSettings, updateSettings } from '@main/core/settingsStore'
import { registerCommand } from './commandRegistry'
import { listWidgets, saveWidgets } from './widgetStore'
import { launchApp } from './appIndex'
import { bridge } from './bridge'
import { notify } from './notificationService'

/**
 * Workspaces — named snapshots of theme + widget layout + pinned apps + open
 * window positions/bounds, captured and restored from the command palette.
 *
 * The five canonical workspace names (Coding, Trading, Gaming, Writing,
 * Meeting) each get a "Save Workspace: <Name>" command that captures current
 * state under that name. Every workspace that actually exists in storage
 * also gets a "Workspace: <Name>" apply command.
 */

const log = createLogger('workspaces')
const KV_KEY = 'workspaces'

export const CANONICAL_WORKSPACE_NAMES = ['Coding', 'Trading', 'Gaming', 'Writing', 'Meeting'] as const

interface BridgeWindowEntry {
  hwnd: number
  title: string
  processName: string
  x: number
  y: number
  w: number
  h: number
  minimized: boolean
}

function isValidWorkspace(w: unknown): w is Workspace {
  if (typeof w !== 'object' || w === null) return false
  const ws = w as Record<string, unknown>
  return (
    typeof ws.id === 'string' &&
    typeof ws.name === 'string' &&
    typeof ws.themeId === 'string' &&
    Array.isArray(ws.widgetLayout) &&
    Array.isArray(ws.pinnedApps) &&
    Array.isArray(ws.windowLayout) &&
    typeof ws.updatedAt === 'number'
  )
}

export function listWorkspaces(): Workspace[] {
  const stored = kvGet<unknown>(KV_KEY)
  if (!Array.isArray(stored)) return []
  const valid = stored.filter(isValidWorkspace)
  if (valid.length !== stored.length) {
    log.warn(`dropped ${stored.length - valid.length} invalid workspace entries`)
  }
  return valid
}

function persist(workspaces: Workspace[]): void {
  kvSet(KV_KEY, workspaces)
}

async function currentWindowLayout(): Promise<WorkspaceWindowLayout[]> {
  // bridge.request() lazily starts the process if it isn't up yet, so no
  // isUp() guard is needed here — just attempt the call and degrade on error.
  try {
    const windows = await bridge.request<BridgeWindowEntry[]>('windows.list')
    return windows
      .filter(
        (w) =>
          w.processName.toLowerCase() !== 'electron' &&
          w.processName.toLowerCase() !== 'electron.exe' &&
          w.title.trim().length > 0 &&
          !w.minimized
      )
      .map((w) => ({
        processName: w.processName,
        titleHint: w.title.slice(0, 24),
        x: w.x,
        y: w.y,
        w: w.w,
        h: w.h
      }))
  } catch (err) {
    log.warn(`could not capture window layout: ${String(err)}`)
    return []
  }
}

/** Snapshot current theme + widget layout + open windows under `name`, overwriting any existing workspace with the same name. */
export async function captureWorkspace(name: string): Promise<Workspace> {
  const themeId = getSettings().appearance.themeId
  const widgetLayout = listWidgets()
  const windowLayout = await currentWindowLayout()

  const existing = listWorkspaces()
  const prior = existing.find((w) => w.name === name)

  const workspace: Workspace = {
    id: prior?.id ?? randomUUID(),
    name,
    themeId,
    widgetLayout,
    // pinnedApps is left untouched on re-capture so the user's manual edits
    // survive a re-save; only seeded empty for brand-new workspaces.
    pinnedApps: prior?.pinnedApps ?? [],
    windowLayout,
    updatedAt: Date.now()
  }

  const next = [...existing.filter((w) => w.name !== name), workspace]
  persist(next)
  log.info(`captured workspace "${name}" (${windowLayout.length} windows, ${widgetLayout.length} widgets)`)
  registerApplyCommands()
  return workspace
}

/** Restore a workspace: widgets, theme, pinned apps, then best-effort window bounds. */
export async function applyWorkspace(id: string): Promise<void> {
  const workspace = listWorkspaces().find((w) => w.id === id)
  if (!workspace) {
    log.warn(`applyWorkspace: no workspace with id ${id}`)
    return
  }

  saveWidgets(workspace.widgetLayout)
  broadcast('widgets:changed', workspace.widgetLayout)

  const nextSettings = updateSettings({ appearance: { themeId: workspace.themeId } })
  broadcast('settings:changed', nextSettings)

  for (const appId of workspace.pinnedApps) {
    try {
      launchApp(appId)
    } catch (err) {
      log.warn(`failed to launch pinned app ${appId}: ${String(err)}`)
    }
  }

  // Best-effort window restore: match saved entries to currently open windows
  // by processName + fuzzy title match, then reposition. Individual failures
  // (window no longer open, bridge down, etc.) are logged and skipped.
  try {
    const openWindows = await bridge.request<BridgeWindowEntry[]>('windows.list')
    for (const saved of workspace.windowLayout) {
      const match = openWindows.find(
        (w) =>
          w.processName.toLowerCase() === saved.processName.toLowerCase() &&
          w.title.includes(saved.titleHint)
      )
      if (!match) {
        log.warn(`window restore miss: no open window for ${saved.processName} "${saved.titleHint}"`)
        continue
      }
      try {
        await bridge.request('windows.setBounds', {
          hwnd: match.hwnd,
          x: saved.x,
          y: saved.y,
          w: saved.w,
          h: saved.h
        })
      } catch (err) {
        log.warn(`windows.setBounds failed for hwnd ${match.hwnd}: ${String(err)}`)
      }
    }
  } catch (err) {
    log.warn(`window restore skipped — bridge unavailable: ${String(err)}`)
  }

  notify({ kind: 'success', title: `Workspace: ${workspace.name}`, source: 'workspaces' })
  log.info(`applied workspace "${workspace.name}"`)
}

export function deleteWorkspace(id: string): void {
  const next = listWorkspaces().filter((w) => w.id !== id)
  persist(next)
  log.info(`deleted workspace ${id}`)
  // Note: stale "workspace.apply.<id>" palette commands for the deleted
  // workspace are left registered until the app restarts (commandRegistry
  // has no unregister, and re-registering only overwrites by id).
  registerApplyCommands()
}

function registerApplyCommands(): void {
  for (const workspace of listWorkspaces()) {
    registerCommand({
      id: `workspace.apply.${workspace.id}`,
      title: `Workspace: ${workspace.name}`,
      subtitle: 'Restore theme, widgets, apps and window layout',
      keywords: 'workspace apply restore layout switch',
      run: () => void applyWorkspace(workspace.id)
    })
  }
}

export function registerWorkspaceCommands(): void {
  for (const name of CANONICAL_WORKSPACE_NAMES) {
    registerCommand({
      id: `workspace.save.${name.toLowerCase()}`,
      title: `Save Workspace: ${name}`,
      subtitle: 'Capture current theme, widgets, apps and window layout',
      keywords: 'workspace save capture snapshot layout',
      run: () => void captureWorkspace(name)
    })
  }
  registerApplyCommands()
}
