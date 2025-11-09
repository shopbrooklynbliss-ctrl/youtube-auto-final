import { FormEvent, useState } from 'react'
import { useRouter } from 'next/router'
import { useAuth } from '../context/AuthContext'
import Layout from '../components/Layout'

export default function RegisterPage() {
  const router = useRouter()
  const { authenticated } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setInfo(null)
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    setLoading(false)
    const data = await res.json().catch(() => ({}))
    if (res.ok) {
      if (!data.session) {
        setInfo('Registration successful. Please check your email to confirm your account.')
      } else {
        router.push('/dashboard')
      }
    } else {
      setError(data.error || 'Registration failed')
    }
  }

  if (authenticated) {
    router.replace('/dashboard')
    return null
  }

  return (
    <Layout>
    <main style={{ padding: '2rem' }}>
      <h1>Register</h1>
      <form onSubmit={onSubmit} style={{ display: 'grid', gap: '0.5rem', maxWidth: 320 }}>
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        <button type="submit" disabled={loading}>{loading ? 'Registering...' : 'Register'}</button>
        {error && <p style={{ color: 'red' }}>{error}</p>}
        {info && <p style={{ color: 'green' }}>{info}</p>}
      </form>
    </main>
    </Layout>
  )
}