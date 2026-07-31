import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const user = await login(username, password)
      navigate(user.role === 'MANAGER' ? '/manager/dashboard' : '/operator/dashboard')
    } catch {
      setError('Invalid username or password.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-cat-grey-950 px-4">
      <div className="w-full max-w-sm rounded-xl border border-cat-grey-700 bg-cat-grey-900 p-8 shadow-xl">
        <div className="mb-6 flex flex-col items-center gap-2">
          <span className="text-4xl font-black text-cat-yellow">▲</span>
          <h1 className="text-xl font-bold text-cat-grey-100">Smart Rental Tracker</h1>
          <p className="text-center text-xs text-cat-grey-200/60">
            VisionLink-style console for heavy equipment rentals
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-cat-grey-200/70">Username</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-md border border-cat-grey-700 bg-cat-grey-950 px-3 py-2 text-sm text-cat-grey-100 outline-none focus:border-cat-yellow"
              placeholder="manager1 or op101"
              autoFocus
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-cat-grey-200/70">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-md border border-cat-grey-700 bg-cat-grey-950 px-3 py-2 text-sm text-cat-grey-100 outline-none focus:border-cat-yellow"
              placeholder="••••••••"
            />
          </div>
          {error && <p className="text-xs text-red-400">{error}</p>}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-md bg-cat-yellow py-2 text-sm font-bold text-cat-black transition hover:bg-cat-yellow-dark disabled:opacity-60"
          >
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <div className="mt-6 rounded-md border border-cat-grey-700 bg-cat-grey-950 px-3 py-2 text-[11px] text-cat-grey-200/50">
          <p className="font-medium text-cat-grey-200/70">Demo credentials</p>
          <p>Manager — manager1 / manager123</p>
          <p>Operator — op101 / operator123</p>
        </div>
      </div>
    </div>
  )
}
