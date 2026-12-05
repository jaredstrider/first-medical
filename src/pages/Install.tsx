import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { canPromptInstall, iosNeedsSafari, isInstalled, onInstallChange, platform, promptInstall } from '../lib/install'
import type { Platform } from '../lib/install'
import { btnPrimary, btnSecondary, card } from '../lib/ui'

const APP_URL = `${window.location.origin}${import.meta.env.BASE_URL}`

function ShareIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="inline align-text-bottom" aria-label="Share">
      <path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7" />
    </svg>
  )
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">{n}</span>
      <div className="pt-0.5 text-sm leading-relaxed">{children}</div>
    </li>
  )
}

/** Plain-language guide for putting the app on a phone's home screen. Works signed in or out. */
export default function Install({ signedIn = true }: { signedIn?: boolean }) {
  const [tab, setTab] = useState<Platform>(platform())
  const [promptReady, setPromptReady] = useState(canPromptInstall())
  const [copied, setCopied] = useState(false)
  const installed = isInstalled()
  const needsSafari = iosNeedsSafari()

  useEffect(() => onInstallChange(() => setPromptReady(canPromptInstall())), [])

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(APP_URL)
      setCopied(true)
    } catch {
      window.prompt('Copy this link:', APP_URL)
    }
  }

  const tabBtn = (p: Platform, label: string) => (
    <button
      onClick={() => setTab(p)}
      className={`flex-1 cursor-pointer rounded-lg px-3 py-1.5 text-sm font-medium ${tab === p ? 'bg-white shadow-sm' : 'text-slate-500'}`}
    >
      {label}
    </button>
  )

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Put the app on your phone</h1>
        <p className="text-sm text-slate-500">
          First Medical works like a normal app once it is on your home screen: its own icon, full screen, and it keeps
          working with no signal. It takes about a minute and there is nothing to download from the App Store.
        </p>
      </div>

      {installed ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          You are already using the home-screen app. Nothing more to do.
        </div>
      ) : (
        <>
          <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
            {tabBtn('ios', 'iPhone')}
            {tabBtn('android', 'Android')}
            {tabBtn('desktop', 'Computer')}
          </div>

          {tab === 'ios' && (
            <div className={card}>
              {needsSafari && (
                <div className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                  You opened this inside another app (like Gmail or WhatsApp). Those cannot add it to your home screen.
                  Copy the link, open <b>Safari</b>, and paste it into the address bar.
                  <div className="mt-2">
                    <button onClick={copyLink} className={btnSecondary}>{copied ? 'Link copied' : 'Copy link'}</button>
                  </div>
                </div>
              )}
              <ol className="space-y-3">
                <Step n={1}>
                  Open <b className="break-all">{APP_URL}</b> in <b>Safari</b> (the blue compass icon). It will not work from
                  the Gmail or WhatsApp browser.
                </Step>
                <Step n={2}>
                  Tap the <b>Share</b> button <ShareIcon />. It is at the bottom of the screen. On newer iPhones, tap the{' '}
                  <b>•••</b> button first, then <b>Share</b>.
                </Step>
                <Step n={3}>
                  Scroll down and tap <b>Add to Home Screen</b>. If <b>Open as Web App</b> is shown, leave it switched on.
                </Step>
                <Step n={4}>Tap <b>Add</b> at the top right.</Step>
                <Step n={5}>
                  Open <b>First Medical</b> from your home screen and <b>sign in once more</b>. The iPhone keeps the
                  home-screen app separate from Safari, so it asks for your password the first time.
                </Step>
              </ol>
            </div>
          )}

          {tab === 'android' && (
            <div className={card}>
              {promptReady && (
                <div className="mb-4">
                  <button onClick={() => promptInstall()} className={`${btnPrimary} w-full justify-center`}>
                    Install the app now
                  </button>
                  <p className="mt-2 text-center text-xs text-slate-500">Or follow the steps below.</p>
                </div>
              )}
              <ol className="space-y-3">
                <Step n={1}>
                  Open <b className="break-all">{APP_URL}</b> in <b>Chrome</b>. If you tapped the link in Gmail or
                  WhatsApp, tap <b>⋮</b> and choose <b>Open in Chrome</b> first.
                </Step>
                <Step n={2}>Tap the <b>⋮</b> menu at the top right.</Step>
                <Step n={3}>
                  Tap <b>Add to Home screen</b> (some phones say <b>Install app</b>), then <b>Install</b>.
                </Step>
                <Step n={4}>Open <b>First Medical</b> from your home screen.</Step>
              </ol>
            </div>
          )}

          {tab === 'desktop' && (
            <div className={card}>
              {promptReady && (
                <button onClick={() => promptInstall()} className={`${btnPrimary} mb-4`}>
                  Install the app now
                </button>
              )}
              <ol className="space-y-3">
                <Step n={1}>Open the app in <b>Chrome</b> or <b>Edge</b>.</Step>
                <Step n={2}>
                  Click the install icon at the right end of the address bar (a small screen with a down arrow), then{' '}
                  <b>Install</b>.
                </Step>
                <Step n={3}>On a computer you can also just keep it as a bookmark. It works the same.</Step>
              </ol>
            </div>
          )}
        </>
      )}

      <div className="text-center">
        {signedIn ? (
          <Link to="/" className="text-sm text-brand-600 hover:underline">Back to the dashboard</Link>
        ) : (
          <a href={import.meta.env.BASE_URL} className="text-sm text-brand-600 hover:underline">Back to sign in</a>
        )}
      </div>
    </div>
  )
}
