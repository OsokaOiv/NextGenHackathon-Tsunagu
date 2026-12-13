// Browser notifications + toasts for status changes. Notifications are
// best-effort: the in-app toast is the reliable feedback, and the browser
// notification is a bonus when the tab is in the background.

export type Toast = { id: number; text: string }

let toastId = 0
const listeners = new Set<(t: Toast) => void>()

export function notifyToast(text: string) {
  const toast = { id: ++toastId, text }
  for (const fn of listeners) fn(toast)
}

export function onToast(fn: (t: Toast) => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (typeof Notification === 'undefined') return false
  if (Notification.permission === 'granted') return true
  if (Notification.permission === 'denied') return false
  const result = await Notification.requestPermission()
  return result === 'granted'
}

export function notifyBrowser(title: string, body: string) {
  if (typeof Notification === 'undefined') return
  if (Notification.permission !== 'granted') return
  if (document.visibilityState === 'visible') return // toast covers it
  try {
    new Notification(title, { body, icon: '/favicon.ico' })
  } catch {
    // notification construction can throw on some mobile browsers; ignore
  }
}