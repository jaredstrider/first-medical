import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { btnPrimary, btnSecondary } from '../lib/ui'
import logo from '../assets/first-medical-logo.jpg'

/** Shown to an account that signed up with a non-First Medical address and is waiting for an admin to approve it. */
export default function Pending() {
  const { profile, refreshProfile, signOut } = useAuth()
  const [checking, setChecking] = useState(false)
  const [stillWaiting, setStillWaiting] = useState(false)

  async function check() {
    setChecking(true)
    setStillWaiting(false)
    await refreshProfile()
    setChecking(false)
    setStillWaiting(true)
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-petrol-900 to-slate-900 p-4">
      <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-8 text-center shadow-xl">
        <img src={logo} alt="First Medical Company" className="mx-auto w-44" />
        <h1 className="text-xl font-bold">Your account is waiting for approval</h1>
        <p className="text-slate-600">
          Thank you{profile?.full_name ? `, ${profile.full_name.trim()}` : ''}. You signed up with{' '}
          <span className="font-medium">{profile?.email}</span>, which is not a First Medical work address. An
          administrator must approve it before you can use the app.
        </p>
        <p className="text-sm text-slate-500">
          If you work at First Medical, sign out and create an account with your @firstmedical.co.za email. That
          gets you in at once.
        </p>
        {stillWaiting && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Not approved yet. Try again later.</p>
        )}
        <div className="flex flex-col gap-2">
          <button onClick={check} disabled={checking} className={`${btnPrimary} justify-center`}>
            {checking ? 'Checking…' : 'Check again'}
          </button>
          <a href={`${import.meta.env.BASE_URL}how-to`} className={`${btnSecondary} justify-center`}>
            Watch how to use the app
          </a>
          <button onClick={signOut} className="cursor-pointer text-sm text-slate-500 hover:underline">
            Sign out
          </button>
        </div>
      </div>
    </div>
  )
}
