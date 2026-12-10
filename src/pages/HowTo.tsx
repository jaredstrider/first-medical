import { Link } from 'react-router-dom'
import { card } from '../lib/ui'

const BASE = `${import.meta.env.BASE_URL}videos/`

const videos = [
  {
    n: 1,
    title: 'Getting started',
    minutes: '2½ min',
    covers: 'Signing in, putting the app on your phone, and reading your dashboard every morning.',
  },
  {
    n: 2,
    title: 'Patients and tube changes',
    minutes: '2 min',
    covers: 'Finding and adding patients, logging a tube change, and how the next change date is worked out for you.',
  },
  {
    n: 3,
    title: 'Visits, notes, stock and tasks',
    minutes: '2 min',
    covers: 'Logging a visit, the patient timeline, stock given, and giving a task to a colleague.',
  },
]

/** Training videos. Open to everyone, signed in or not, so new staff can watch before they sign up. */
export default function HowTo({ signedIn = true }: { signedIn?: boolean }) {
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold">How to use the app</h1>
        <p className="mt-1 text-slate-600">
          Three short videos. Watch them in order. Tap the play button on a video to start it.
        </p>
      </div>

      {videos.map((v) => (
        <section key={v.n} className={`${card} space-y-3`}>
          <div>
            <h2 className="text-lg font-semibold">
              Video {v.n}: {v.title}
              <span className="ml-2 text-sm font-normal text-slate-400">{v.minutes}</span>
            </h2>
            <p className="text-sm text-slate-600">{v.covers}</p>
          </div>
          <video
            controls
            playsInline
            preload="metadata"
            poster={`${BASE}how-to-${v.n}.jpg`}
            className="aspect-video w-full rounded-lg bg-slate-100"
          >
            <source src={`${BASE}how-to-${v.n}.mp4`} type="video/mp4" />
            <track kind="captions" src={`${BASE}how-to-${v.n}.vtt`} srcLang="en" label="English" />
          </video>
        </section>
      ))}

      <p className="text-center text-sm">
        <Link to="/" className="font-medium text-brand-600 hover:underline">
          {signedIn ? 'Back to the dashboard' : 'Back to sign in'}
        </Link>
      </p>
    </div>
  )
}
