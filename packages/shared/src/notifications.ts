/** Notification system types. */

export type NotificationKind = 'info' | 'success' | 'warn' | 'danger'

export interface NotificationItem {
  id: string
  kind: NotificationKind
  title: string
  body?: string
  /** subsystem that raised it ("crypto", "timer", "downloads", "system") */
  source: string
  createdAt: number
  read: boolean
  /** optional http(s) URL or file path to open on click */
  openTarget?: string
}
