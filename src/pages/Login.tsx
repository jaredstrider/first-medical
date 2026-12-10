import { useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { btnPrimary } from '../lib/ui'
import logo from '../assets/first-medical-logo.jpg'

export default function Login() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setInfo('')
    setBusy(true)
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) setError(error.message)
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } },
        })
        if (error) setError(error.message)
        else if (!data.session) setInfo('Check your email to confirm your account, then sign in.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-petrol-900 to-slate-900 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-xl">
        <div className="mb-6 text-center">
          <img src={logo} alt="First Medical Company" className="mx-auto mb-3 w-52" />
          <p className="text-sm text-slate-500">Patient Follow-Up & Tube Change Tracking</p>
          <a
            href={`${import.meta.env.BASE_URL}how-to`}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-brand-200 px-3 py-1.5 text-sm font-medium text-brand-700 hover:bg-brand-50"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <path d="M10 8l6 4-6 4z" fill="currentColor" />
            </svg>
            How to use the app (videos)
          </a>
        </div>
        <form onSubmit={submit} className="space-y-3">
          {mode === 'signup' && (
            <div>
              <label>Full name</label>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} required placeholder="Jane Smith" />
            </div>
          )}
          <div>
            <label>Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="you@firstmedical.co.za" />
            {mode === 'signup' && (
              <p className="mt-1 text-xs text-slate-500">
                Use your @firstmedical.co.za work email to get in straight away. Other emails wait for approval.
              </p>
            )}
          </div>
          <div>
            <label>Password</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
          </div>
          {error && <div className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-600">{error}</div>}
          {info && <div className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-700">{info}</div>}
          <button type="submit" disabled={busy} className={`${btnPrimary} w-full justify-center`}>
            {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>
        </form>
        <button
          onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(''); setInfo('') }}
          className="mt-4 w-full cursor-pointer text-center text-sm text-brand-600 hover:underline"
        >
          {mode === 'signin' ? 'New user? Create an account' : 'Already registered? Sign in'}
        </button>
        <a
          href={`${import.meta.env.BASE_URL}install`}
          className="mt-3 block text-center text-xs text-slate-500 hover:underline"
        >
          Put the app on your phone’s home screen
        </a>
      </div>
    </div>
  )
}
