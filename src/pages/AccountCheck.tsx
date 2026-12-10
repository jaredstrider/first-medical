import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { btnPrimary } from '../lib/ui'

/** Shown while the signed-in account is checked, or when the check failed (no signal on a first sign-in). */
export default function AccountCheck({ failed }: { failed: boolean }) {
  const { refreshProfile, signOut } = useAuth()
  const [busy, setBusy] = useState(false)

  if (!failed) {
    return <div className="flex min-h-screen items-center justify-center text-slate-400">Loading…</div>
  }

  async function retry() {
    setBusy(true)
    await refreshProfile()
    setBusy(false)
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-lg font-bold">We could not check your account</h1>
        <p className="text-sm text-slate-600">
          This usually means there is no signal. Move to a spot with signal, then tap Try again.
        </p>
        <button onClick={retry} disabled={busy} className={`${btnPrimary} w-full justify-center`}>
          {busy ? 'Checking…' : 'Try again'}
        </button>
        <button onClick={signOut} className="cursor-pointer text-sm text-slate-500 hover:underline">
          Sign out
        </button>
      </div>
    </div>
  )
}
