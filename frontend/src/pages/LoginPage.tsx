import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { setToken } from '../lib/api'

interface LoginPageProps {
  onLogin: (employee: unknown) => void
}

export default function LoginPage({ onLogin }: LoginPageProps) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const navigate = useNavigate()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    try {
      const response = await fetch('http://localhost:5000/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })

      const data = await response.json()
      if (!response.ok) {
        setMessage(data.message || 'Login failed')
        return
      }

      localStorage.setItem('cmms-auth', JSON.stringify(data.employee))
      setToken(data.token)
      onLogin(data.employee)
      navigate('/dashboard')
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
      <form onSubmit={handleLogin} className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-2xl">
        <div className="mb-8">
          <h1 className="text-2xl font-semibold text-white">CMMS Login</h1>
          <p className="mt-2 text-sm text-slate-400">Manufacturing Maintenance Management System</p>
        </div>
        <div className="space-y-4">
          <input className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-white outline-none" placeholder="Username" value={username} onChange={(e) => setUsername(e.target.value)} />
          <input className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-white outline-none" type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="submit" className="w-full rounded-lg bg-blue-600 px-4 py-2 font-medium text-white">Login</button>
          {message ? <p className="text-sm text-red-400">{message}</p> : null}
        </div>
      </form>
    </div>
  )
}
