// Home-screen install support.
// Android/Chrome fires `beforeinstallprompt` once, early, often before the
// install page is open, so we catch it at startup and keep it for later.

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: InstallPromptEvent | null = null
const listeners = new Set<() => void>()

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  deferred = e as InstallPromptEvent
  listeners.forEach((l) => l())
})
window.addEventListener('appinstalled', () => {
  deferred = null
  listeners.forEach((l) => l())
})

export function canPromptInstall() {
  return deferred !== null
}

export function onInstallChange(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export async function promptInstall() {
  if (!deferred) return false
  await deferred.prompt()
  const { outcome } = await deferred.userChoice
  deferred = null
  listeners.forEach((l) => l())
  return outcome === 'accepted'
}

export function isInstalled() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export type Platform = 'ios' | 'android' | 'desktop'

export function platform(): Platform {
  const ua = navigator.userAgent
  // iPadOS reports itself as a Mac, so check for touch too
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios'
  if (/Android/.test(ua)) return 'android'
  return 'desktop'
}

/** On iPhone, only Safari reliably offers "Add to Home Screen".
 *  The Gmail, Outlook and WhatsApp in-app browsers do not offer it at all. */
export function iosNeedsSafari() {
  const ua = navigator.userAgent
  if (platform() !== 'ios') return false
  return /CriOS|FxiOS|EdgiOS|GSA|OPiOS|FBAN|FBAV|Instagram|Line\//.test(ua) || !/Safari/.test(ua)
}

const DISMISS_KEY = 'fm:install-banner-dismissed'

export function bannerDismissed() {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1'
  } catch {
    return false
  }
}

export function dismissBanner() {
  try {
    localStorage.setItem(DISMISS_KEY, '1')
  } catch {
    /* private mode: banner just comes back next time */
  }
}
